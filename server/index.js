import express from 'express';
import apiApp from './app.js';

const app = express();
const port = Number(process.env.PORT || 3001);

app.use('/api', apiApp);

app.listen(port, () => {
  console.log(`Backend server listening on http://localhost:${port}`);
});
