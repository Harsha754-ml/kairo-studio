# Testing

Run `npm run typecheck`, `npm test`, and `npm run build`. Browser testing should verify both tools, controls, persistence after refresh, SVG vector content and decoded PNG dimensions. See PROJECT_STATUS.md for the actual results of this session. Automated browser coverage, screenshot inspection and hardware-specific testing remain to be established.

Session results: build, typecheck and four Vitest tests passed. Desktop visual inspection confirmed FORM and WAVE render and switching works. No Playwright tests or mobile inspection were run; export and restoration remain unverified in browser.
