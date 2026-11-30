import { Hono } from 'hono'

const app = new Hono().basePath("/api")
app.get('/', (c) => {
  return c.text('KP Dex API is running!')
})
app.post('/github-events', (c) => {
  console.log(JSON.stringify(c.body))
  return c.text('Hello Hono!')
})

export default app
