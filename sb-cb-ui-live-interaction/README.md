# @sunbird-cb/live-interaction

The Live Interaction run time, `LiveInteractionPlayModule`: the Program Coordinator's lobby, question deck and stage, the shared question and result pieces the learner player reuses, and the RTS socket layer (`RtsConnection`, `RtsSessionStore`, `FakeRtsConnection`).

It is a package of its own, so socket fixes ship without a `@sunbird-cb/consumption` release. It depends on Angular, Angular Material, rxjs and `@sunbird-cb/utils-v2` (for telemetry and the current user). Authoring (the form builder, the picker, session resources) stays in `@sunbird-cb/consumption`.

## Commands

Run these from this folder:

| Command | What it does |
|---|---|
| `yarn install` | Installs the workspace. |
| `yarn test` (or `npx jest`) | Runs the unit tests. `@sunbird-cb/utils-v2` imports `moment`, which this workspace does not install: jest maps it to `library/sunbird-cb/live-interaction/moment.jest.js`, a stand-in built on `dayjs`. |
| `yarn build` | Builds `dist/sunbird-cb/live-interaction` in **partial** compilation mode (`defaultConfiguration: production`): the build you publish, from `dist/sunbird-cb/live-interaction`. The linked portals run it too. |
| `yarn build-watch` | The same build, rebuilt on every change. |
| `yarn build:prod` | The same as `yarn build`. For a **full** compilation build, run `yarn build --configuration development`; ng-packagr refuses to publish that one. |

## Telemetry and the current user

The coordinator and stage raise interact telemetry through `@sunbird-cb/utils-v2`'s root `EventService`, and read the signed-in user from its root `ConfigurationsService.userProfile`. The host must provide both, with what they need (the `environment` token for `EventService`, `HttpClient` for `ConfigurationsService`). Both portals already do. If either is missing or fails, events are dropped silently and `currentUser()` is `null`; no feature breaks.

Every event is `raiseInteractTelemetry(edata, object, pageContext)`:

| Argument | Value |
|---|---|
| `edata` | `{ type: 'click', subType: 'lobby' \| 'question-deck' \| 'leave-dialog' \| 'header', id: <action id>, target?: 'Q<n>', pageid?: <string> }` |
| `object` | `{ id: <groupId>, type: 'LiveInteraction', rollup: { l1: <programId>, l2: <batchId>, l3: <sessionId> } }` |
| `pageContext` | `{ module: 'Live Interaction' }` |

The action ids (`LI_TELEMETRY_ACTIONS`) are raised when the user acts, not when a reply arrives, and only when something changes:

| Screen | Action ids |
|---|---|
| Lobby | `li-launch` (once confirmed), `li-display-qr-stage` |
| Question Deck | `li-push-question`, `li-stop-answers`, `li-resume-answers` (target: the question); `li-next`, `li-prev`, `li-select-question` (target: the question moved to); `li-reveal-answer`; `li-show-results`, `li-hide-results`; `li-timer-on`, `li-timer-off`; `li-timer-change` (`pageid`: the new seconds); `li-close-session` (once confirmed) |
| Leave dialog | `li-leave-stay` (Stay, Escape or backdrop), `li-leave`, `li-leave-end-all` |
| Header | `li-view-stage` (coordinator), `li-view-coordinator` (stage), `li-tab-lobby`, `li-tab-deck`, `li-tab-reports` |

The stage raises only `li-view-coordinator`. Page impressions are not raised here: the portal shell raises them from the route data.

## Using it in the creation portal before it is published

Until the first publish, the portal uses a local link to the built dist, as it does for `consumption`. Build first, then from `CBP-PORTAL-PACKAGES/` run:

```sh
ln -s ../../../sb-cb-ui-components/sb-cb-ui-live-interaction/dist/sunbird-cb/live-interaction \
  sunbird-cb-creationportal/node_modules/@sunbird-cb/live-interaction
```

Then restart the portal's `ng serve`.

The link lives in `node_modules`, so a `yarn install` or `npm install` in the portal removes it. Run the command again after every install. Don't add the package to the portal's `package.json` while it is linked.

Once the package is published (`yarn build`, then publish `dist/sunbird-cb/live-interaction`), add `@sunbird-cb/live-interaction` to the portal's `package.json` and remove the link.
