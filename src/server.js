import app from './app.js';
import { envConfig } from './config/config.js';
app.listen(parseInt(envConfig.PORT), () => {
  console.log(`Server is listening on http://localhost:${envConfig.PORT}`);
});
