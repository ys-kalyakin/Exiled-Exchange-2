// @ts-check
import child_process from "child_process";
import electron from "electron";
import esbuild from "esbuild";

const isDev = !process.argv.includes("--prod");

const electronRunner = (() => {
  /** @type {child_process.ChildProcess | null} */
  let handle = null;
  return {
    restart() {
      console.info("Restarting Electron process.");

      if (handle) handle.kill();
      const args = ["."];
      if (process.platform === "linux") {
        args.unshift("--ozone-platform", "x11");
      }
      handle = child_process.spawn(String(electron), args, {
        stdio: "inherit",
      });
    },
  };
})();

const mainContext = await esbuild.context({
  entryPoints: ["src/main.ts"],
  bundle: true,
  minify: !isDev,
  platform: "node",
  external: [
    "electron",
    "uiohook-napi",
    "electron-overlay-window-next",
    "electron-overlay-window",
    "gamepad-node",
    "@sensslen/node-gamepad",
    "dbus-next",
  ],
  outfile: "dist/main.js",
  sourcemap: isDev ? "inline" : false,
  define: {
    "process.env.STATIC": isDev ? '"../build/icons"' : '"."',
    "process.env.VITE_DEV_SERVER_URL": isDev
      ? '"http://localhost:5173"'
      : "null",
    // colocated vitest blocks (import.meta.vitest) are dev/test-only and
    // would otherwise warn about import.meta in the CJS output
    "import.meta.vitest": isDev ? "import.meta.vitest" : "undefined",
  },
  plugins: isDev
    ? [
        {
          name: "electron-runner",
          setup(build) {
            build.onEnd((result) => {
              if (!result.errors.length) electronRunner.restart();
            });
          },
        },
      ]
    : [],
});

if (isDev) {
  await mainContext.watch();
} else {
  await mainContext.rebuild();
  mainContext.dispose();
}
