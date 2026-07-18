module.exports = {
  apps: [
    {
      name: "aura-backend",
      cwd: __dirname,
      script: "dist/src/server.js",
      node_args: "--import ./dist/src/instrument.js"
    }
  ]
};
