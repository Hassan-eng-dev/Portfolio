#!/usr/bin/env node
/**
 * One-off import of the designs from the old portfolio
 * (hassanadel-47.github.io/Graphics_Portfolio) into Supabase.
 *
 * Reads scripts/old-portfolio/manifest.json and the original images in
 * old-portfolio-import/images/ (git-ignored), uploads each image to the
 * `portfolio-uploads` bucket, and creates one `projects` row per manifest
 * entry: first image = cover, the rest = gallery (`project_images`).
 *
 * Auth (pick one, both read from .env, never committed):
 *   SUPABASE_SERVICE_ROLE_KEY=...          (bypasses RLS), or
 *   IMPORT_ADMIN_EMAIL=... + IMPORT_ADMIN_PASSWORD=...  (signs in as the admin)
 *
 * Usage:
 *   node scripts/old-portfolio/import.mjs --dry-run   # show what would happen
 *   node scripts/old-portfolio/import.mjs             # import as drafts (published = false)
 *   node scripts/old-portfolio/import.mjs --publish   # import and publish
 *
 * Safe to re-run: a project whose slug already exists is skipped.
 */
import { readFileSync, existsSync } from 'node:fs'
import { resolve, dirname, extname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createClient } from '@supabase/supabase-js'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '../..')
const imagesDir = resolve(root, 'old-portfolio-import/images')
const BUCKET = 'portfolio-uploads'

const args = new Set(process.argv.slice(2))
const dryRun = args.has('--dry-run')
const publish = args.has('--publish')

function loadEnv(file) {
  if (!existsSync(file)) return
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
    if (!m || process.env[m[1]] !== undefined) continue
    process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2')
  }
}
loadEnv(resolve(root, '.env'))

const { SUPABASE_URL, SUPABASE_KEY, SUPABASE_SERVICE_ROLE_KEY, IMPORT_ADMIN_EMAIL, IMPORT_ADMIN_PASSWORD } =
  process.env

if (!SUPABASE_URL) throw new Error('SUPABASE_URL is missing from .env')

const manifest = JSON.parse(readFileSync(resolve(here, 'manifest.json'), 'utf8'))

const missing = manifest.flatMap((p) => p.images.map((i) => i.file)).filter((f) => !existsSync(resolve(imagesDir, f)))
if (missing.length) throw new Error(`Missing image files in ${imagesDir}:\n  ${missing.join('\n  ')}`)

const contentTypes = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' }

async function getClient() {
  if (SUPABASE_SERVICE_ROLE_KEY) {
    return createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })
  }
  if (IMPORT_ADMIN_EMAIL && IMPORT_ADMIN_PASSWORD && SUPABASE_KEY) {
    const client = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } })
    const { error } = await client.auth.signInWithPassword({ email: IMPORT_ADMIN_EMAIL, password: IMPORT_ADMIN_PASSWORD })
    if (error) throw error
    return client
  }
  throw new Error('Set SUPABASE_SERVICE_ROLE_KEY, or IMPORT_ADMIN_EMAIL + IMPORT_ADMIN_PASSWORD, in .env')
}

async function main() {
  const totalImages = manifest.reduce((n, p) => n + p.images.length, 0)
  console.log(`${manifest.length} projects, ${totalImages} images${dryRun ? ' (dry run)' : ''}`)

  if (dryRun) {
    for (const p of manifest) console.log(`  [${p.category}] ${p.slug} — ${p.images.length} image(s)`)
    return
  }

  const client = await getClient()

  const { data: existing, error: listError } = await client.from('projects').select('slug, sort_order')
  if (listError) throw listError
  const existingSlugs = new Set(existing.map((p) => p.slug))
  let nextSort = existing.reduce((max, p) => Math.max(max, p.sort_order + 1), 0)

  for (const p of manifest) {
    if (existingSlugs.has(p.slug)) {
      console.log(`skip  ${p.slug} (already exists)`)
      continue
    }

    const urls = []
    for (const image of p.images) {
      const path = `projects/old-portfolio/${p.slug}/${image.file}`
      const body = readFileSync(resolve(imagesDir, image.file))
      const { error } = await client.storage.from(BUCKET).upload(path, body, {
        contentType: contentTypes[extname(image.file).toLowerCase()] ?? 'application/octet-stream',
        cacheControl: '31536000',
        upsert: true,
      })
      if (error) throw new Error(`Upload failed for ${path}: ${error.message}`)
      urls.push(client.storage.from(BUCKET).getPublicUrl(path).data.publicUrl)
    }

    const { data: project, error: insertError } = await client
      .from('projects')
      .insert({
        title: p.title,
        slug: p.slug,
        description: p.description,
        category: p.category,
        tags: p.tags,
        published: publish,
        sort_order: nextSort++,
        cover_image_url: urls[0],
      })
      .select('id')
      .single()
    if (insertError) throw insertError

    const gallery = p.images.slice(1).map((image, i) => ({
      project_id: project.id,
      image_url: urls[i + 1],
      alt_text: image.alt,
      sort_order: i,
    }))
    if (gallery.length) {
      const { error } = await client.from('project_images').insert(gallery)
      if (error) throw error
    }

    console.log(`added ${p.slug} — ${p.images.length} image(s)${publish ? '' : ' (draft)'}`)
  }

  console.log('Done.')
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err)
  process.exit(1)
})
