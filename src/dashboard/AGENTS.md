# Admin dashboard

The admin's dashboard is Payload's Modular Dashboard (`admin.dashboard`, experimental in Payload 3),
configured here: widgets are server components in `widgets/`, registered in `config.ts`, and
`layout.ts` picks each role's default layout. Behind the `staffDashboard` experiment; off, everyone
gets Payload's collection cards. Build widgets as the root guide's "Admin UI" section says.

- A widget reads as the signed-in user (`req`, `overrideAccess: false`), so access rules still
  decide what it shows.
- Payload renders widgets without a Suspense boundary, so a widget that queries wraps its async
  part in `<Suspense>` with a loading state (`MyArticlesWidget`), or the whole dashboard waits on it.
- Payload saves a layout someone rearranges as their preference, which wins over the default.
  The view switch (`ViewSwitch/`, a `beforeDashboard` component) saves `staff-dashboard-view` and
  clears that saved layout, so the role's default or the classic cards show.
