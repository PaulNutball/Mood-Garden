# Mood Garden development

- Keep Mood Garden local-first. Accounts and cloud services are optional.
- Protect existing albums, collections, rankings and Reflection history. Keep album and collection identifiers stable. Preserve Universe positions, custom album sizes, intentional ranking gaps and compatibility with existing backups.
- Maintain the minimalist dark interface. Reuse existing functions and components. Avoid unnecessary modals, interface clutter and architectural rewrites.
- Retrieve metadata outside ordinary rendering paths.
- Keep scope and tool usage economical. Preserve unrelated user changes and work in logical checkpoints during larger tasks.
- Run targeted tests for small changes and broader regression tests for major releases. Report only tests and deployments actually verified.
- Follow the existing Git, Vercel deployment and local version archive workflow in [DEPLOYMENT.md](DEPLOYMENT.md).
