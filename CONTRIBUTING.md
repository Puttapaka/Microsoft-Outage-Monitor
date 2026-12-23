# Contributing

Run ./run.sh once to install the project dependencies. Use a separate test instance without credentials or real alerts. For frontend development run npm run dev from frontend while the backend runs on port 8000.

Before opening a pull request run these checks from the repository root.

```sh
.venv/bin/python -m unittest backend.test_main
npm --prefix frontend run build
node frontend/test.mjs
node frontend/terrain-test.mjs
node frontend/navigation-test.mjs
node frontend/console-test.mjs
```

The browser suite requires a running app on port 8000 and local Chrome. It saves settings, starts and ends a simulation and triggers a real check. CI uses Playwright Chromium and the Docker build.

Describe the change and include desktop and mobile screenshots for visible changes. Remove any private tenant or network information.
