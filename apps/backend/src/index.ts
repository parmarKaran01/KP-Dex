import { Hono } from 'hono'

const app = new Hono().basePath("/api")
app.get('/', (c) => {
  return c.text('KP Dex API is running!')
})
app.post('/github-events', async (c) => {
  const body = await c.req.json()

  console.log('Received body:', JSON.stringify(body))

  return c.json({
    success: true,
    received: body,
  })
})

export default app
