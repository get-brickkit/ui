::code mcp-inspector.tsx inspector.tsx

The inspector does not connect to anything. You pass the servers with their tools, and functions that connect, sign in and call. Those functions usually go to your own server, which holds the MCP client.

The form has a field for text, numbers, yes or no and fixed choices. Anything else in the schema gets a JSON field, and a schema with rules between fields is JSON only. The form checks what it can say clearly. The tool has the last word.

Everything a server sends is shown as plain text, with invisible characters written out. What a tool says about itself starts with "Says", because the server can claim anything.

### Keyboard

| Key        | What it does                                          |
| ---------- | ----------------------------------------------------- |
| Tab        | Moves through the servers, their tools, and the form. |
| Enter      | Calls the tool from any single-line field.            |
| Arrow keys | Switch between form and JSON, and move in lists.      |

If the form is not complete, the focus goes to the first field with a problem.

### Screen readers

The servers are a navigation region, and the tool that is open is marked as current. The state of a server and of a call are read out when they change. A field has its description and its error attached.
