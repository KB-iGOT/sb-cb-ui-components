# @sunbird-cb/live-interaction

The Live Interaction run time, `LiveInteractionPlayModule`: the Program Coordinator's lobby, question deck and stage, the shared question and result pieces the learner player reuses, and the RTS socket layer (`RtsConnection`, `RtsSessionStore`, `FakeRtsConnection`).

It is a package of its own, so socket fixes ship without a `@sunbird-cb/consumption` release. It depends only on Angular, Angular Material and rxjs. Authoring (the form builder, the picker, session resources) stays in `@sunbird-cb/consumption`.

## Commands

Run these from this folder:

| Command | What it does |
|---|---|
| `yarn install` | Installs the workspace. |
| `yarn test` (or `npx jest`) | Runs the unit tests. |
| `yarn build` | Builds `dist/sunbird-cb/live-interaction` in **full** compilation mode, for the dist linked into a portal's dev server (that server does not run the Angular linker on it). |
| `yarn build-watch` | The same build, rebuilt on every change. |
| `yarn build:prod` | Builds in **partial** compilation mode, for publishing. ng-packagr refuses to publish a full build. |

## Using it in the creation portal before it is published

Until the first publish, the portal uses a local link to the built dist, as it does for `consumption`. Build first, then from `CBP-PORTAL-PACKAGES/` run:

```sh
ln -s ../../../sb-cb-ui-components/sb-cb-ui-live-interaction/dist/sunbird-cb/live-interaction \
  sunbird-cb-creationportal/node_modules/@sunbird-cb/live-interaction
```

Then restart the portal's `ng serve`.

The link lives in `node_modules`, so a `yarn install` or `npm install` in the portal removes it. Run the command again after every install. Don't add the package to the portal's `package.json` while it is linked.

Once the package is published (`yarn build:prod`, then publish `dist/sunbird-cb/live-interaction`), add `@sunbird-cb/live-interaction` to the portal's `package.json` and remove the link.
