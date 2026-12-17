# @stylistic/hub-contract

The Stylistic Hub API v1 as TypeScript types, for every plugin. Types only: nothing here reaches a bundle.

- `openapi.json` is the OpenAPI document of one released server. It is now the server **1.6.1** (`server-v1.6.1`).
- `src/openapi.d.ts` is generated from it by [openapi-typescript](https://openapi-ts.dev); never edit it.
- `src/index.d.ts` names the schemas the plugins use.

## Moving to a newer server

In a checkout of `stylistic-hub` at the server's tag:

```
bun scripts/openapi-doc.ts . <this folder>/openapi.json
```

Then here: `bun run generate`, update the version above, and run `bun run verify` at the repository root. A plugin that no longer type checks is using something the server changed.

The hub's own CI refuses a breaking change against its last server release, so a newer snapshot only adds. A plugin that sends a new field must still check the server version from `GET /status` first: users can run an older server.
