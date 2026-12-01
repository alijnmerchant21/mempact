# Mempact web console

The Next.js front end for Mempact: the landing page, demo sign-in and the admin and member console. It talks to the FastAPI layer in `../api`.

See the main [README](../README.md) for setup. In short, with the API running on port 8000:

```bash
npm install
npm run dev        # http://localhost:3000
```

`NEXT_PUBLIC_API_URL` (default `http://localhost:8000`) points the console at the API.
