import { Hono } from 'hono'

const app = new Hono()
app.basePath("/api")
app.post('/github-events', (c) => {
  console.log(JSON.stringify(c.body))
  return c.text('Hello Hono!')
})

export default app
