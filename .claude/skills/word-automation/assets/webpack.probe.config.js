/* global module, __dirname, process */

const path = require("node:path");
const fs = require("node:fs");

const pluginDir = path.resolve(__dirname, "../../../../plugins/word");
const req = (id) => require(require.resolve(id, { paths: [pluginDir] }));
const HtmlWebpackPlugin = req("html-webpack-plugin");
const devCerts = req("office-addin-dev-certs");
const babelLoader = require.resolve("babel-loader", { paths: [pluginDir] });
const tsLoader = require.resolve("ts-loader", { paths: [pluginDir] });
const presetEnv = require.resolve("@babel/preset-env", { paths: [pluginDir] });
const presetTypescript = require.resolve("@babel/preset-typescript", { paths: [pluginDir] });

/** Lab middleware: one-shot autorun command and log upload, inert without LAB_DIR. */
function labMiddleware(middlewares, devServer) {
  const labDir = process.env.LAB_DIR;
  const app = devServer.app;
  app.use((request, _response, next) => {
    if (labDir && !request.url.startsWith("/lab-log")) {
      fs.appendFileSync(path.join(labDir, "access.log"), `${new Date().toISOString()} ${request.method} ${request.url}\n`);
    }
    next();
  });
  app.get("/lab-autorun", (request, response) => {
    const requester = String(request.query.doc || "");
    if (!labDir) {
      response.status(204).end();
      return;
    }
    fs.appendFileSync(path.join(labDir, "requests.log"), `${new Date().toISOString()} ${requester}\n`);
    const commandFile = path.join(labDir, "autorun.json");
    if (!fs.existsSync(commandFile)) {
      response.status(204).end();
      return;
    }
    const command = JSON.parse(fs.readFileSync(commandFile, "utf8").replace(/^\uFEFF/, ""));
    if (command.docIncludes && !requester.includes(command.docIncludes)) {
      response.status(204).end();
      return;
    }
    fs.unlinkSync(commandFile);
    response.type("application/json").send(command);
  });
  app.post("/lab-log", (request, response) => {
    if (!labDir) {
      response.status(204).end();
      return;
    }
    let body = "";
    request.setEncoding("utf8");
    request.on("data", (chunk) => (body += chunk));
    request.on("end", () => {
      const logsDir = path.join(labDir, "logs");
      fs.mkdirSync(logsDir, { recursive: true });
      const action = String(request.query.action || "run").replace(/[^a-z0-9-]/gi, "");
      fs.writeFileSync(path.join(logsDir, `${action}.log`), body, "utf8");
      response.status(204).end();
    });
  });
  return middlewares;
}

module.exports = async (_env, options) => {
  const dev = options.mode !== "production";
  const httpsOptions = await devCerts.getHttpsServerOptions();
  return {
    mode: options.mode,
    context: __dirname,
    entry: {
      probe: path.join(__dirname, "word-update-probe.ts"),
    },
    output: {
      path: process.env.PROBE_DIST || path.join(__dirname, "probe-dist"),
      filename: "word-update-probe.js",
      clean: true,
    },
    resolve: {
      extensions: [".ts", ".tsx", ".js"],
      modules: [path.join(pluginDir, "node_modules"), "node_modules"],
    },
    resolveLoader: {
      modules: [path.join(pluginDir, "node_modules")],
    },
    module: {
      rules: [
        {
          test: /\.ts$/,
          exclude: /node_modules/,
          use: {
            loader: babelLoader,
            options: {
              presets: [
                [presetEnv, { targets: { esmodules: false } }],
                presetTypescript,
              ],
            },
          },
        },
        {
          test: /\.tsx$/,
          exclude: /node_modules/,
          use: {
            loader: tsLoader,
            options: {
              transpileOnly: true,
              configFile: path.join(pluginDir, "tsconfig.json"),
              compilerOptions: { jsx: "react", noEmit: false },
            },
          },
        },
      ],
    },
    plugins: [
      new HtmlWebpackPlugin({
        filename: "taskpane.html",
        template: path.join(__dirname, "word-update-probe.html"),
        chunks: ["probe"],
      }),
    ],
    devServer: {
      host: "localhost",
      port: Number(process.env.PROBE_PORT || 3010),
      server: { type: "https", options: httpsOptions },
      headers: { "Access-Control-Allow-Origin": "*" },
      setupMiddlewares: labMiddleware,
      hot: false,
      liveReload: false,
    },
    performance: { hints: false },
  };
};
