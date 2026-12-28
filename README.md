# participate-app-mfe

Contract-native Suncoast participation module for reusable Directus-managed page blocks.

## Ownership

- Directus owns pages, slugs, navigation, layout, access rules, block placement, copy, and visual content.
- This repository owns reusable interactive capabilities selected through block properties.
- The shell owns identity, navigation, GraphQL transport, credentials, toasts, telemetry, and browser lifecycle.
- The external CMS theme owns colors, typography, and light/dark mode through the shared `--cms-*` variables.
- `participation-service` owns waitlist, subscription, feedback, and contact workflows.
- `community-service` owns the authenticated Discourse facade.

The module does not create or map pages. A Directus editor selects one of these experiences:

- `waitlist`
- `subscribe`
- `feedback`
- `contact`
- `community`

## First review checkpoint

This checkpoint establishes the module contract, Directus-editable properties, shell-owned transport, accessible form states, local preview, tests, and CI. The service adapters intentionally fail closed until their live integrations are reviewed and enabled.

## Local checks

```bash
npm ci
npm run build
```

Run `npm run dev` and open the printed local URL to review each experience with preview data.

## License

Original work in this repository is licensed under the
[GNU Affero General Public License, version 3 only](LICENSE) (`AGPL-3.0-only`).
Third-party materials and files with separate license notices retain their own terms.
