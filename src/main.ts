import 'dotenv/config';
import { JiraChecklistClient } from './index';

const run = async () => {
  const config = {
    email: process.env.EMAIL || 'your-email@example.com',
    apiToken: process.env.API_TOKEN || 'your-api-token',
    jiraDomain: process.env.JIRA_DOMAIN || 'your-domain.atlassian.net',
  };

  const client = new JiraChecklistClient(config);

  try {
    console.log('Connecting to Jira...');
    const checklist = await client.loadTicket('PROJ-123');

    console.log(`Found ${checklist.tasks.length} tasks.`);

    // const response = await checklist.editName(checklist.tasks[0].id, `${checklist.tasks[0].summary}_`);
    // const response = await checklist.setStatus(checklist.tasks[1].id, true, 'done');
    // const response = await checklist.add('A new Checkbox!', checklist.tasks.length);
    // const response = await checklist.add('A new Checkbox!', checklist.tasks.length);
    // const response = await checklist.remove(checklist.tasks[0].id);
    // const response = await checklist.reorder([...checklist.tasks].reverse().map((e) => e.id));
    // const response = await checklist.addMultiple(
    //   [
    //     {
    //       checklistId: null,
    //       summary: '---some header',
    //       fixed: false,
    //       order: 0,
    //       isOptional: false,
    //     },
    //     {
    //       checklistId: null,
    //       summary: 'some checkbox',
    //       fixed: false,
    //       order: 1,
    //       isOptional: false,
    //     },
    //   ].map((e, i) => ({ ...e, order: i + checklist.tasks.length })),
    // );

    // const response = await checklist.overwrite([
    //   {
    //     checklistId: null,
    //     summary: '---some header',
    //     fixed: false,
    //     order: 0,
    //     isOptional: false,
    //   },
    //   {
    //     checklistId: null,
    //     summary: 'some checkbox',
    //     fixed: false,
    //     order: 1,
    //     isOptional: false,
    //   },
    // ]);

    // const templates = await checklist.templates();
    // const response = await checklist.applyTemplate(templates[0].id, false);

    console.log('Done!');
  } catch (error) {
    console.error('Error:', error);
  }
};

run();
