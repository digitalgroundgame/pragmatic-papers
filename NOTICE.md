# Notice

## What the license covers

The source code in this repository is licensed under the GNU Affero General Public License,
version 3 only (`AGPL-3.0-only`). The full text is in [LICENSE](LICENSE).

If you run a modified copy of this code as a website or other network service, the AGPL
requires you to offer its users the source code of your copy. The site's footer links to
this repository for that reason; keep an equivalent link in yours.

## What it doesn't cover

These are not licensed under the AGPL, and all rights are reserved unless their own license
says otherwise:

- **The Pragmatic Papers name, logos and brand images**, including the logo, icon and Open
  Graph image files in `public/`. A fork must use its own name and branding.
- **Articles and other site content.** They live in the site's database, not this repository,
  and belong to their writers and the publication.
- **Fonts.** The private `@digitalgroundgame/fonts` package is licensed to us and can't be
  redistributed. Other bundled fonts (Inter, Libertinus Serif) keep their own licenses, the SIL
  Open Font License 1.1.
- **Third-party packages** in `node_modules`, under their own licenses.

## Earlier MIT-licensed code

This project started from Payload's website template, which is MIT licensed:

```
MIT License

Copyright (c) 2018-2026 Payload CMS, LLC <info@payloadcms.com>

Permission is hereby granted, free of charge, to any person obtaining
a copy of this software and associated documentation files (the
'Software'), to deal in the Software without restriction, including
without limitation the rights to use, copy, modify, merge, publish,
distribute, sublicense, and/or sell copies of the Software, and to
permit persons to whom the Software is furnished to do so, subject to
the following conditions:

The above copyright notice and this permission notice shall be
included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED 'AS IS', WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.
IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY
CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT,
TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE
SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
```

Until version 2.13.0, `package.json` declared the whole project MIT, so contributions made
before the switch to the AGPL were offered under the MIT license, and copies of those versions
stay MIT. The same permission notice applies to them, with the copyright held by
Digital Ground Game and the project's contributors. Contributions from then on are made under
the AGPL (see [CONTRIBUTING.md](CONTRIBUTING.md)).
