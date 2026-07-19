import 'dotenv/config'
import app from './app.js'

const port = process.env.PORT || 5174

app.listen(port, () => {
  console.log(`DocuChat API listening on http://localhost:${port}`)
})
