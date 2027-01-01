/* global module, __dirname, process */

const path = require("node:path");
const { pluginDirectory } = require("../plugin-root.ts");

const pluginDir = pluginDirectory("word");
const req = (id) => require(require.resolve(id, { paths: [pluginDir] }));
const HtmlWebpackPlugin = req("html-webpack-plugin");
const babelLoader = require.resolve("babel-loader", { paths: [pluginDir] });
const tsLoader = require.resolve("ts-loader", { paths: [pluginDir] });
const presetEnv = require.resolve("@babel/preset-env", { paths: [pluginDir] });
const presetTypescript = require.resolve("@babel/preset-typescript", { paths: [pluginDir] });

module.exports = async (_env, options) => ({
  mode: options.mode || "production",
  context: __dirname,
  devtool: "source-map",
  entry: {
    setup: path.join(__dirname, "setup.ts"),
    host: path.join(__dirname, "host.ts"),
  },
  output: {
    path: path.resolve(__dirname, "../../../dist/e2e/word/lab"),
    filename: "[name].js",
    clean: true,
  },
  resolve: {
    extensions: [".ts", ".tsx", ".js"],
    alias: {
      "@word-plugin": pluginDir,
    },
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
      filename: "setup.html",
      template: path.join(__dirname, "setup.html"),
      chunks: ["setup"],
    }),
  ],
  performance: { hints: false },
});
