const express = require('express');
const fs = require('fs/promises');
const path = require('path');
const matter = require('gray-matter');
const MarkdownIt = require('markdown-it');

const app = express();
const md = new MarkdownIt({
  html: false,
  linkify: true,
  typographer: true,
});

const PORT = process.env.PORT || 3000;
const POSTS_DIR = path.join(__dirname, 'posts');

app.use(express.urlencoded({ extended: false }));
app.use(express.static(path.join(__dirname, 'public')));

function escapeHtml(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function slugify(value = '') {
  const slug = String(value)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  return slug || `post-${Date.now()}`;
}

function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return 'Undated';
  }

  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function stripMarkdown(markdown = '') {
  return markdown
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[>*_`~-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function pageTemplate(title, content) {
  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(title)}</title>
    <link rel="stylesheet" href="/styles.css" />
  </head>
  <body>
    <header class="site-header">
      <div class="container nav-row">
        <a class="brand" href="/">Posty</a>
        <nav>
          <a href="/">Home</a>
          <a class="button-link" href="/posts/new">New Post</a>
        </nav>
      </div>
    </header>
    <main class="container">
      ${content}
    </main>
  </body>
</html>`;
}

function renderNewPostPage(values = {}, error = '') {
  const errorHtml = error ? `<p class="error">${escapeHtml(error)}</p>` : '';

  return pageTemplate(
    'New Post',
    `
      <section class="hero small-hero">
        <h1>Write a new post</h1>
        <p>Create a Markdown post and save it straight into the <code>posts</code> folder.</p>
      </section>
      <section class="card form-card">
        ${errorHtml}
        <form method="POST" action="/posts" class="post-form">
          <label>
            <span>Title</span>
            <input type="text" name="title" value="${escapeHtml(values.title || '')}" required />
          </label>
          <label>
            <span>Slug (optional)</span>
            <input type="text" name="slug" value="${escapeHtml(values.slug || '')}" placeholder="my-first-post" />
          </label>
          <label>
            <span>Markdown content</span>
            <textarea name="content" rows="14" required>${escapeHtml(values.content || '')}</textarea>
          </label>
          <button type="submit">Publish Post</button>
        </form>
      </section>
    `
  );
}

async function ensurePostsDir() {
  await fs.mkdir(POSTS_DIR, { recursive: true });
}

async function getAllPosts() {
  await ensurePostsDir();
  const files = await fs.readdir(POSTS_DIR);

  const posts = await Promise.all(
    files
      .filter((file) => file.endsWith('.md'))
      .map(async (file) => {
        const slug = path.basename(file, '.md');
        const raw = await fs.readFile(path.join(POSTS_DIR, file), 'utf8');
        const { data, content } = matter(raw);
        const title = data.title || slug.replace(/-/g, ' ');
        const excerpt = stripMarkdown(content).slice(0, 180);

        return {
          slug,
          title,
          date: data.date || null,
          excerpt,
        };
      })
  );

  return posts.sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));
}

async function getPostBySlug(slug) {
  await ensurePostsDir();
  const safeSlug = slugify(slug);
  const filePath = path.join(POSTS_DIR, `${safeSlug}.md`);
  const raw = await fs.readFile(filePath, 'utf8');
  const { data, content } = matter(raw);

  return {
    slug: safeSlug,
    title: data.title || safeSlug.replace(/-/g, ' '),
    date: data.date || null,
    contentHtml: md.render(content),
  };
}

app.get('/', async (req, res, next) => {
  try {
    const posts = await getAllPosts();
    const postCards = posts.length
      ? posts
          .map(
            (post) => `
              <article class="card post-card">
                <p class="post-date">${escapeHtml(formatDate(post.date))}</p>
                <h2><a href="/posts/${encodeURIComponent(post.slug)}">${escapeHtml(post.title)}</a></h2>
                <p>${escapeHtml(post.excerpt || 'No preview available yet.')}</p>
                <a class="read-more" href="/posts/${encodeURIComponent(post.slug)}">Read post →</a>
              </article>
            `
          )
          .join('')
      : '<p class="empty-state">No posts yet. Create one to get started.</p>';

    res.send(
      pageTemplate(
        'Posty Blog',
        `
          <section class="hero">
            <h1>Simple Markdown blog</h1>
            <p>Posts are loaded directly from the <code>posts</code> folder.</p>
            <a class="button-link" href="/posts/new">Create a post</a>
          </section>
          <section class="post-grid">
            ${postCards}
          </section>
        `
      )
    );
  } catch (error) {
    next(error);
  }
});

app.get('/posts/new', (req, res) => {
  res.send(renderNewPostPage());
});

app.post('/posts', async (req, res, next) => {
  const title = (req.body.title || '').trim();
  const slugInput = (req.body.slug || title).trim();
  const content = (req.body.content || '').trim();

  if (!title || !content) {
    return res.status(400).send(renderNewPostPage(req.body, 'Title and content are required.'));
  }

  const slug = slugify(slugInput);
  const filePath = path.join(POSTS_DIR, `${slug}.md`);

  try {
    await ensurePostsDir();

    try {
      await fs.access(filePath);
      return res.status(409).send(renderNewPostPage(req.body, 'A post with that slug already exists.'));
    } catch {
      // File does not exist yet.
    }

    const safeTitle = title.replace(/\r?\n/g, ' ').replace(/"/g, '\\"');
    const fileContents = `---\ntitle: "${safeTitle}"\ndate: "${new Date().toISOString().slice(0, 10)}"\n---\n\n${content}\n`;

    await fs.writeFile(filePath, fileContents, 'utf8');
    res.redirect(`/posts/${slug}`);
  } catch (error) {
    next(error);
  }
});

app.get('/posts/:slug', async (req, res, next) => {
  try {
    const post = await getPostBySlug(req.params.slug);

    res.send(
      pageTemplate(
        post.title,
        `
          <article class="card single-post">
            <p class="post-date">${escapeHtml(formatDate(post.date))}</p>
            <h1>${escapeHtml(post.title)}</h1>
            <div class="post-content">${post.contentHtml}</div>
          </article>
        `
      )
    );
  } catch (error) {
    if (error.code === 'ENOENT') {
      return res.status(404).send(
        pageTemplate(
          'Post Not Found',
          `
            <section class="card single-post">
              <h1>Post not found</h1>
              <p>The requested Markdown file could not be located.</p>
              <a class="button-link" href="/">Back to home</a>
            </section>
          `
        )
      );
    }

    next(error);
  }
});

app.use((error, req, res, next) => {
  console.error(error);
  res.status(500).send(
    pageTemplate(
      'Server Error',
      `
        <section class="card single-post">
          <h1>Something went wrong</h1>
          <p>Please check the server console for details.</p>
        </section>
      `
    )
  );
});

app.listen(PORT, () => {
  console.log(`Posty is running at http://localhost:${PORT}`);
});
