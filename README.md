# POSTY-APP

Simple Node.js blog app that serves Markdown posts from the `posts/` folder.

## Features

- lists all Markdown posts on the home page
- renders individual posts as HTML
- includes a form to add new posts from the browser
- ships with a sample post in `posts/welcome-to-posty.md`

## Run it locally

1. Install **Node.js LTS** if it is not already available.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start the app:
   ```bash
   npm start
   ```
4. Open `http://localhost:3000`

## Project files

- `server.js` - Express server and blog routes
- `posts/` - Markdown post files
- `public/styles.css` - simple styling
