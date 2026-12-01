# Wheel & Axle Bench

Sakura Atelier · The Mechanics Workshop

An interactive windlass for exploring torque, mechanical advantage, travel and work. The Three.js workshop and the orthographic projection share a deterministic TypeScript model.

## Open the included build

Extract the release. From the folder containing `dist`, start a local HTTP server.

```sh
python -m http.server 4173 --directory dist
```

In Windows PowerShell, use `py -m http.server 4173 --directory dist` if Python is installed through the Windows launcher. Open [http://localhost:4173](http://localhost:4173). The included build works with a local network connection between the browser and server, even when the computer has no Internet access.

The build also registers a service worker on localhost and HTTPS. After its first successful load and cache install, the same address can reload offline. Fonts, geometry, texture generation and sound are all local.

## Use the bench

- Drag the brass handle to wind in or pay out rope. Releasing the handle engages the brake.
- The 5°, quarter-turn and one-turn buttons run the same mechanism. When a turn button has focus, Left and Right move 5° and Shift changes the step to 15°. Escape stops a demonstration.
- Use **Change Radius** to preview radii, select a load and reverse the drive. **Apply & zero the rig** sets the new geometry and measurement origin.
- Open **See Inside** to trace the concentric paths. After 180°, **Unwrap the Paths** lays both distances on the same ruler.
- Open **Work & resistance** on the Gauge to change resistance and see useful work, input work, dissipated energy and efficiency. A change in resistance starts a new work measurement at the current height.
- **Projection view** gives an exact interactive front view. It is also the fallback if the browser cannot start WebGL 2. A narrow or touch viewport automatically uses the lighter 3D tier. Motion settings follow the operating system preference.

## Edit and rebuild

Use Node.js 22.18 or later. Install dependencies once before building.

```sh
npm ci
npm run dev
npm test
npm run build
npm run preview
```

`src/physics.ts` is the standalone SI-unit model. `src/scene` contains the Three.js workshop and mechanism. `src/Projection.tsx` contains the orthographic rendering. `src/Panels.tsx` contains the gauges, comparisons and learning panels.

## GitHub Pages

The included build uses relative asset URLs. Copy the contents of `dist/`, including `.nojekyll`, to the publishing branch’s root or its `docs/` folder. In repository **Settings → Pages**, choose **Deploy from a branch** and select that branch and folder. A project site then opens at `https://OWNER.github.io/REPOSITORY/`. [GitHub Pages publishing source](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

You can also build for an explicit Pages path. On Bash:

```sh
WHEEL_BASE=/REPOSITORY/ npm run build
```

On PowerShell:

```powershell
$env:WHEEL_BASE = '/REPOSITORY/'
npm run build
```

Use `/` for a site served at its own origin root. When verifying a new build with a browser that has cached a previous release, load it online once to refresh the service worker.

## Measurement model

The maximum lift is 38 cm. A full revolution stops early if the load reaches this limit. All parts share the shaft angle. The small axial pitch of the groove is included when deriving the effective winding radius. The force view uses the projection into the wheel plane. The required effort assumes steady lifting with a tangential pull. Captured trials record the current upward stroke, and lowering is tracked as a controlled return.

See `ASSET-CREDITS.md` for credits and `verification/` for measured results and screenshots.
