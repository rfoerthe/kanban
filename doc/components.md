# Components

The interface uses React 19, Tailwind CSS 4 and [shadcn/ui](https://ui.shadcn.com) controls based on Base UI. Shared parts are in `src/components`. Everything that belongs to one module is in the directory of that module.

## Shared parts

| Component or hook | Purpose |
|---|---|
| `Workspace`, `PageHeader` in [workspace.tsx](../src/components/workspace.tsx) | Sidebar with the current user, title bar of a page |
| `useWorkspace()`, `useCanEdit()` in the same file | User, boards and rights in client components |
| [ActionForm](../src/components/action-form.tsx) | Form for a Server Action, with locked fields while saving, an error and a success message |
| [useMutation](../src/components/use-mutation.ts) | Runs a change outside a form and handles its errors |
| [Confirm](../src/components/confirm.tsx) | Dialog before something is deleted |
| [ErrorMessage](../src/components/feedback.tsx) | Error text that screen readers announce |
| [Markdown, MarkdownEditor](../src/components/markdown.tsx) | Shows and edits Markdown |
| [ThemeToggle](../src/components/theme-toggle.tsx) | Light, dark or like the system |
| [ui](../src/components/ui) | Basic controls such as button, input, dialog, dropdown menu and side panel |

Selection lists are native `<select>` elements with the classes in `selectClass`.

`Markdown` ignores HTML. It shows an image only as its alternative text, so opening a task never loads anything from another server.

## Modules

| Module | Components |
|---|---|
| [boards](../src/features/boards/components) | Overview, header, toolbar with filters, board, column, and the dialogs for board, column, workflow, access, templates and transfer |
| [tasks](../src/features/tasks/components) | Card, task list, task page, quick view, editor, comments, labels, tools such as checklist and time log, and the dialogs for moving and copying |
| [collaboration](../src/features/collaboration) | Dashboard, inbox, search |
| [planning](../src/features/planning), [reports](../src/features/reports) | Calendar and timeline, metrics and charts |
| [automation](../src/features/automation), [integrations](../src/features/integrations), [admin](../src/features/admin) | One page each |
| [auth](../src/features/auth/components), [users](../src/features/users/components) | Sign-in, settings, accounts |

Pages in `src/app` are server components. They load the data and pass it to these client components. The task page and the quick view on a board both use `TaskDetail`.

## Forms

```tsx
<ActionForm
  reset
  success={tr("Saved")}
  save={(data) => updateTool(task.id, task.version, {
    type: "check-add",
    title: field(data, "title"),
  })}
>
  <label className="field">
    {tr("Title")}
    <Input name="title" required maxLength={200} />
  </label>
  <Button type="submit">{tr("Add")}</Button>
</ActionForm>
```

- `field()` returns trimmed text, `nullable()` returns `null` for an empty field and `optionalNumber()` a number or `null`.
- `reset` empties the form after saving.
- `failure` replaces the general error message. Throw a `FormError` inside `save` to show a specific one.

Limits such as `maxLength` in the form help people while typing. The Zod schema of the action is what counts.

## Styles

Colors, radii and fonts are variables in [globals.css](../src/app/globals.css), once for the light and once for the dark theme. The file also defines a few classes for recurring parts:

| Class | Use |
|---|---|
| `workspace-body` | Scrolling content area below the title bar |
| `panel`, `panel-title` | Card with a border and its heading |
| `field` | Label above an input |
| `check` | Checkbox with text |
| `hint` | Small explanatory text |
| `tool-row` | Buttons and controls in a row that wraps |
| `markdown` | Formatted text |

Fonts are installed as packages and served by the app. Check every change in both themes and at phone width. Below 768 pixels the sidebar moves into a menu and the task table becomes a list of cards.

## Languages

The interface is available in English and German. The English text is the key:

```tsx
const tr = useTranslator();
return <Button>{tr("Add task")}</Button>;
```

- German texts are in [de.json](../src/features/i18n/de.json). A missing entry appears in English, and no check reports it. Add the translation together with the text.
- `tr.language` contains `de` or `en`, for example to format a date.
- The choice in **Settings** is saved in the cookie `kanban_language` for a year. Without the cookie the language of the browser decides: German if it comes first, otherwise English.
- Server Actions return English messages, which the component translates.
