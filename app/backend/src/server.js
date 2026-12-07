import { createLogServer } from './collector.js'

const port = Number(process.env.PORT ?? 8787)
const directory = process.env.LOG_DIR ?? 'logs'

createLogServer(directory).listen(port, () => {
  console.log(`SCOUT log collector on :${port}, writing to ${directory}/`)
})
