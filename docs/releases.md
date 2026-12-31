# Builds and releases

## Published outputs

- Product page: https://net-attack.github.io/werkhaus-werkbox-konfigurator/
- Browser configurator: https://net-attack.github.io/werkhaus-werkbox-konfigurator/konfigurator/
- Downloads: https://github.com/net-attack/werkhaus-werkbox-konfigurator/releases/latest

The public website is entirely static. Development still binds to localhost. Private `local/` media and user projects are not build inputs and are never copied to Pages or desktop packages.

## Local builds

Use Node.js 22.12 or newer supported LTS, then:

```sh
npm ci
npm test
npx playwright install chromium
npm run test:browser
npm run build
npm run build:offline
npm run build:site
npm run desktop:prepare
npm run desktop:pack
```

`site-dist/` contains the product page, documentation and `konfigurator/` application. Relative Vite asset URLs support the repository subpath. Serve this directory with any local static HTTP server to preview it. No external fonts or runtime CDNs are required.

`desktop:prepare` generates `dist-offline/index.html` and stages only the standalone app, launcher and legal files under `desktop-app/`. `desktop:pack` creates a package for the current host platform. GitHub Actions builds Windows portable EXE and Linux x64 AppImage / tar.gz on their respective native runners. Electron is a build/runtime shell, not a new project backend. BrowserWindow uses an isolated, sandboxed renderer without Node.js integration.

Linux: make the AppImage executable before starting it (`chmod +x Werkbox-Planer-*.AppImage`). Systems without FUSE can use the tar.gz distribution or AppImage extraction. Windows: run the portable EXE. These community builds are not code-signed, so the operating system may ask you to confirm the publisher. No automatic updater is installed.

The desktop app and standalone HTML are offline-capable. The hosted app needs an initial network load and does not currently install a service worker. Manufacturer links and optional price refresh require an explicit online action.

## CI and release process

- Pull requests and main pushes run unit tests and native drag-and-drop browser regressions, the Vite build, standalone build and static-site build.
- Successful main builds deploy the generated static site with GitHub Pages Actions.
- Push a version tag matching `v<package version>` to build desktop packages. Both platform jobs must succeed before a release is published.
- Release assets contain desktop packages and a standalone HTML download, plus checksums. The tagged repository supplies corresponding application source, dependency lockfile, build scripts and license notices. Preserve Electron's bundled runtime notices when redistributing a desktop package.

To release a new version, change the package version and lockfile, run the checks, commit and push main, then create and push its `v` tag. The workflow checks that the tag and package version match. Failed builds do not create a partially published release.

## Licensing

Application source and original documentation are GPL-3.0-only. Third-party components retain their own licenses. User photos, private room designs, manufacturer trademarks and external product artwork are outside that source license. See LICENSE, LICENSING.md and THIRD_PARTY_NOTICES.md in the repository and desktop package.
