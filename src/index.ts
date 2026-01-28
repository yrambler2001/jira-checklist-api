import * as cheerio from 'cheerio';

export interface JiraConfig {
  email: string;
  apiToken: string;
  jiraDomain: string;
}

export interface ChecklistItem {
  id: string;
  _id?: string;
  summary: string;
  status: string;
  fixed: boolean;
  order: number;
  isOptional: boolean;
  checklistId: string | null;
  [key: string]: any;
}

export interface ChecklistResponse {
  items: ChecklistItem[];
  checklists: any[];
  issueGlobalChecklists: any[];
}

export class JiraChecklistClient {
  private authHeader: string;
  private pluginKey = 'com.gebsun.plugins.jira.issuechecklist';

  constructor(private config: JiraConfig) {
    this.authHeader = `Basic ${Buffer.from(`${config.email}:${config.apiToken}`).toString('base64')}`;
  }

  async loadTicket(ticketKey: string) {
    const { jiraDomain } = this.config;

    // 1. Get the Plugin Module Key via Jira Internal API
    const pluginIdResponse = await fetch(`https://${jiraDomain}/rest/gira/1/?operation=issueViewInteractiveQuery`, {
      headers: {
        'content-type': 'application/json',
        Authorization: this.authHeader,
      },
      method: 'POST',
      body: JSON.stringify({
        query: `
            query issueViewInteractiveQuery($issueKey: String!) {
              viewIssue(issueKey: $issueKey) {
                contentPanels {
                  edges {
                    node {
                      addonKey
                      moduleKey
                    }
                  }
                }
              }
            }
          `,
        variables: { issueKey: ticketKey },
        operationName: 'issueViewInteractiveQuery',
      }),
    }).then((r) => r.json());

    // issue-checklist-content-checklist-1111111111111111111
    const edge = pluginIdResponse.data?.viewIssue?.contentPanels?.edges?.find((e: any) => e.node.addonKey === this.pluginKey);

    if (!edge) {
      throw new Error(`Checklist plugin not found on ticket ${ticketKey}`);
    }
    const checklistPluginId = edge.node.moduleKey;

    // 2. Get Ticket Details (ID, Project ID)
    const ticketUrl = `https://${jiraDomain}/rest/api/3/issue/${ticketKey}?fields=project,issuetype`;
    const ticketResponse = await fetch(ticketUrl, {
      method: 'GET',
      headers: {
        Authorization: this.authHeader,
        Accept: 'application/json',
      },
    }).then((r) => r.json());

    if (!ticketResponse.id) {
      throw new Error(`Could not fetch details for ticket ${ticketKey}`);
    }

    const ticketId = ticketResponse.id;
    const projectId = ticketResponse.fields.project.id;

    // 3. Generate Signed URL for Plugin Access
    const payloadToEncode: any = {
      'plugin-key': this.pluginKey,
      'product-context': JSON.stringify({
        'project.key': ticketResponse.fields.project.key,
        'project.id': projectId,
        'issue.id': ticketId,
        'issue.key': ticketKey,
        'issuetype.id': ticketResponse.fields.issuetype.id,
      }),
      key: checklistPluginId,
      width: '100%',
      height: '100%',
      classifier: 'json',
    };

    const encodedBody = new URLSearchParams(payloadToEncode).toString();

    // 4. Fetch the Plugin Iframe URL
    const pluginData = await fetch(`https://${jiraDomain}/plugins/servlet/ac/${this.pluginKey}/${checklistPluginId}`, {
      headers: {
        'content-type': 'application/x-www-form-urlencoded',
        Authorization: this.authHeader,
      },
      body: encodedBody,
      method: 'POST',
    }).then((r) => r.json());

    // 5. Scrape the HTML to get JWTs
    const pluginHTMLPage = await fetch(pluginData.url).then((r) => r.text());
    const $ = cheerio.load(pluginHTMLPage);

    const context = {
      prefetchedItems: JSON.parse($('meta[name="prefetchedItems"]').attr('content') || '[]'),
      authJWT: $('meta[name="token"]').attr('content') || '',
      ICJWT: $('meta[name="icToken"]').attr('content') || '',
      isIssueDone: $('meta[name="issueIsDone"]').attr('content') || 'false',
      backendEndpoint: $('meta[name="ap-local-base-url"]').attr('content') || '',
      ticketKey,
      ticketId,
      projectId,
    };

    if (!context.authJWT || !context.backendEndpoint) {
      throw new Error('Failed to extract authentication tokens from Jira Plugin.');
    }

    // Return a controller with the scraping context closed over
    return new ChecklistController(context);
  }
}

// --- Controller Class ---

class ChecklistController {
  constructor(
    private ctx: {
      prefetchedItems: ChecklistItem[];
      authJWT: string;
      ICJWT: string;
      isIssueDone: string;
      backendEndpoint: string;
      ticketKey: string;
      ticketId: string;
      projectId: string;
    },
  ) {}

  get tasks(): ChecklistItem[] {
    return this.ctx.prefetchedItems;
  }

  private async request(endpoint: string, method: string, body: any): Promise<ChecklistResponse> {
    const { backendEndpoint, ticketKey, ticketId, projectId, isIssueDone, authJWT, ICJWT } = this.ctx;

    const params = new URLSearchParams({
      issueId: ticketId,
      projectId,
      isIssueDone,
    });

    const url = `${backendEndpoint}/rest/api/1/${ticketKey}/${endpoint}${endpoint.includes('?') ? '&' : '?'}${params.toString()}`;
    console.log(url);
    const res = await fetch(url, {
      method,
      headers: {
        accept: 'application/json, text/plain, */*',
        authorization: `JWT ${authJWT}`,
        'content-type': 'application/json',
        'x-ic-token': `JWT ${ICJWT}`,
      },
      body: body ? JSON.stringify(body) : null,
    });

    if (!res.ok) {
      throw new Error(`Api Call Failed: ${res.status} ${res.statusText}`);
    }

    return res.json();
  }

  async editName(itemId: string, newName: string) {
    return this.request('task', 'POST', {
      checklistId: null,
      editedItem: { id: itemId, summary: newName },
      analytics: { source: 'no-icon' },
    });
  }

  async setStatus(itemId: string, isChecked: boolean, statusStr: string) {
    return this.request('task', 'POST', {
      checklistId: null,
      editedItem: {
        id: itemId,
        status: isChecked ? statusStr : 'open',
        fixed: isChecked,
      },
      analytics: null,
    });
  }

  async add(itemName: string, order: number, isDivider = false) {
    return this.request('task', 'PUT', {
      checklistId: null,
      summary: (isDivider ? '---' : '') + itemName,
      fixed: false,
      order,
      isOptional: false,
    });
  }

  async remove(itemId: string) {
    const { backendEndpoint, ticketKey, ticketId, projectId, isIssueDone, authJWT, ICJWT } = this.ctx;
    const params = new URLSearchParams({
      checklistId: 'null',
      issueId: ticketId,
      projectId,
      isIssueDone,
    });

    const url = `${backendEndpoint}/rest/api/1/${ticketKey}/task/${itemId}?${params.toString()}`;

    return fetch(url, {
      method: 'DELETE',
      headers: {
        accept: 'application/json',
        authorization: `JWT ${authJWT}`,
        'x-ic-token': `JWT ${ICJWT}`,
      },
    }).then((r) => r.json());
  }

  async reorder(orderedIds: string[]) {
    const changes = orderedIds.reduce((prev, curr, index) => ({ ...prev, [curr]: { order: index } }), {});

    return this.request('taskorder/?checklistId=null', 'POST', {
      changes,
      analytics: { type: 'dnd', source: null },
    });
  }

  async addMultiple(items: Partial<ChecklistItem>[]) {
    return this.request('tasks/?checklistId=null', 'PUT', {
      items,
      checklistId: null,
    });
  }

  async overwrite(items: Partial<ChecklistItem>[]) {
    return this.request('overwrite/', 'POST', {
      items,
      checklistId: null,
      isDefaultChecklist: true,
    });
  }

  async templates() {
    const { backendEndpoint, projectId, authJWT, ICJWT } = this.ctx;
    const url = `${backendEndpoint}/rest/api/1/template/?projectId=${projectId}`;

    return fetch(url, {
      method: 'GET',
      headers: {
        accept: 'application/json',
        authorization: `JWT ${authJWT}`,
        'x-ic-token': `JWT ${ICJWT}`,
      },
    }).then((r) => r.json());
  }

  async applyTemplate(templateId: string, overwrite = false) {
    return this.request(`loadtemplates/?templateId=${templateId}&append=${!overwrite}&checklistId=null`, 'GET', null);
  }
}
