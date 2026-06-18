const { startServer } = require('./server/index');
const { DEFAULT_SERVER_HOST, DEFAULT_SERVER_PORT } = require('./server/app-config');

const port = Number(process.env.WRITING_PORT || DEFAULT_SERVER_PORT);

startServer({
    host: DEFAULT_SERVER_HOST,
    port,
    staticDir: __dirname,
    openBrowser: true
}).catch((err) => {
    console.error('Failed to start Writing desktop mode:', err);
    process.exit(1);
});
