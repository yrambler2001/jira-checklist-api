# Jira Checklist Client

A robust TypeScript client for interacting with the **Jira Issue Checklist** plugin (by Gebsun) programmatically.

This library automates the process of authenticating with Jira, retrieving the plugin's internal iframe context, and extracting the necessary JWT tokens to perform CRUD operations on checklists via the plugin's API.

## Features

- **Zero-Config Authentication**: Automatically handles the "dance" of fetching the plugin iframe and scraping valid JWT tokens.
- **Full CRUD**: Add, Edit, Remove, and Toggle status of checklist items.
- **Organization**: Reorder items and add dividers/headers.
- **Bulk Operations**: Add multiple items at once or overwrite the entire checklist.
- **Templates**: Fetch and apply saved checklist templates programmatically.
- **Type-Safe**: Written in TypeScript with full type definitions.

## Why use this client instead of the Official API?

The official "Checklists for Jira" documentation suggests using the standard Jira API to modify a custom field. However, that approach has significant limitations compared to this library:

| Feature              | [Official Method (Jira API)](https://docs.herocoders.com/checklist/checklist-api)                                                                                                      | This Client (Plugin API)                                                                                                  |
| :------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------ |
| **Configuration**    | **Complex:** Requires enabling "Sync to Custom Fields" and manually adding the "Checklist Text" field to Jira Edit Screens.                                                            | **Zero Config:** Works out-of-the-box. No Jira admin access or field configuration required.                              |
| **Data Integrity**   | **Risky:** You must fetch the entire checklist as a text string, parse it, modify it, and upload the whole string back. This creates race conditions and breaks checklist item history | **Safe:** Perform **atomic operations** (e.g., "check item #5"). You modify only what you need without touching the rest. |
| **Granularity**      | **Low:** Treats the checklist as one big Markdown blob.                                                                                                                                | **High:** Interact with specific items by ID, toggle statuses, and reorder without parsing text.                          |
| **Next-Gen Support** | **Limited:** Has restrictions with Global Custom Fields in Team-managed (Next-Gen) projects.                                                                                           | **Full:** Works seamlessly on both Company-managed and Team-managed projects.                                             |

## Installation

```bash
npm install
```

## Configuration

Create a `.env` file in the root of your project with your Jira credentials:

```env
EMAIL=your-email@example.com
API_TOKEN=your-atlassian-api-token
JIRA_DOMAIN=your-domain.atlassian.net

```

> **Note:** You can generate an API Token from your [Atlassian Account Settings](https://id.atlassian.com/manage-profile/security/api-tokens).

## Usage

### 1. Initialization

Import the client and load a specific ticket. This establishes the session and retrieves the necessary tokens.

```typescript
import "dotenv/config";
import { JiraChecklistClient } from "./src/index";

const config = {
  email: process.env.EMAIL!,
  apiToken: process.env.API_TOKEN!,
  jiraDomain: process.env.JIRA_DOMAIN!,
};

const client = new JiraChecklistClient(config);

// Connect to a specific ticket (e.g., PROJ-123)
const checklist = await client.loadTicket("PROJ-123");

console.log(`Current items: ${checklist.tasks.length}`);
```

### 2. Manage Items

Once the `checklist` controller is loaded, you can perform operations.

**Add Items & Headers:**

```typescript
// Add a standard checkbox at the end
await checklist.add("Verify deployment", checklist.tasks.length);

// Add a Header/Divider (pass true as the 3rd argument)
await checklist.add("Post-Launch Checks", checklist.tasks.length, true);
```

**Toggle Status:**

```typescript
const itemId = checklist.tasks[0].id;

// Mark as Done
await checklist.setStatus(itemId, true, "done");

// Mark as Skipped
await checklist.setStatus(itemId, true, "skipped");

// Re-open
await checklist.setStatus(itemId, false, "open");
```

**Edit & Delete:**

```typescript
// Rename an item
await checklist.editName(itemId, "Updated Item Name");

// Remove an item
await checklist.remove(itemId);
```

### 3. Bulk Operations & Reordering

```typescript
// Reorder items (reverse the current list)
const reversedIds = [...checklist.tasks].reverse().map((t) => t.id);
await checklist.reorder(reversedIds);

// Add multiple items at once
await checklist.addMultiple([
  { summary: "Phase 1", order: 0 },
  { summary: "Phase 2", order: 1 },
]);

// Overwrite the ENTIRE checklist (Dangerous: replaces existing list)
await checklist.overwrite([
  { summary: "---Setup", fixed: false, order: 0 },
  { summary: "Install deps", fixed: false, order: 1 },
]);
```

### 4. Templates

You can list available templates defined in your project and apply them to the issue.

```typescript
// Get all available templates for this project
const templates = await checklist.templates();

if (templates.length > 0) {
  const templateId = templates[0].id;

  // Apply template (overwrite = false appends to existing list)
  await checklist.applyTemplate(templateId, false);
}
```

## How It Works

The standard Jira API does not expose data from third-party plugins easily. This client works by:

1. Querying Jira's internal GraphQL API (`issueViewInteractiveQuery`) to find the plugin instance on the ticket.
2. Generating a signed JWT request to load the plugin's iframe URL.
3. Fetching the iframe HTML and parsing it with `cheerio`.
4. Extracting the `authJWT` and `ICJWT` (Inter-Component) tokens from the page meta tags.
5. Using these tokens to communicate directly with the plugin's backend endpoints (`/rest/api/1/...`).

## Development

```bash
# Install dependencies
npm install

# Run the development script (src/main.ts)
npm run dev

```

## License

ISC
