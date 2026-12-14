// Round-3 entry program for the make.fun X boost bounty (Node 22, standard library only).
// The entry itself is a list of X posts in POSTS.json at the repository root: 1 to 4 public
// posts, all from one X account, each quoting or replying directly to a different make.fun
// pool post. This program validates that list locally and then copies POSTS.json into the
// output directory, which is everything the grader asks of it. It scores nothing itself;
// the house reads POSTS.json from the repository and each post's counts from X.
//
// Validation rules applied here:
//   - POSTS.json parses as JSON with a "posts" array of 1 to 4 strings.
//   - Every string is an x.com (or twitter.com) status address with a numeric id,
//     written without leading zeros, and never a post of @makefunai itself.
//   - Every post belongs to the same handle, compared case-insensitively.
//   - No two entries name the same post id.
// Any violation prints the reason to stderr and exits 1 without writing output.
// On success the program writes a canonical copy of the list: every address rewritten
// to https://x.com/<handle>/status/<id> in input order, serialized with fixed
// two-space indentation and a trailing newline, so the two grader runs produce
// byte-identical output even if the committed file's own formatting ever changes.
//
// Outside the grader container, MAKEFUN_BOT_DIR and MAKEFUN_OUTPUT_DIR stand in for
// /bot and /output:
//   mkdir -p out && MAKEFUN_BOT_DIR=. MAKEFUN_OUTPUT_DIR=out node main.ts

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const BOT_DIR = process.env.MAKEFUN_BOT_DIR ?? '/bot';
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

function fail(message: string): never {
  console.error(`POSTS.json rejected: ${message}`);
  process.exit(1);
}

// One status address, with the host spellings X itself accepts: an optional www. or
// mobile. prefix on x.com or twitter.com, then /<handle>/status/<digits>. A trailing
// query string or fragment is tolerated and ignored, matching how the house reads it.
const STATUS_ADDRESS =
  /^https:\/\/(?:www\.|mobile\.)?(?:x\.com|twitter\.com)\/([A-Za-z0-9_]{1,15})\/status\/(\d+)(?:[?#].*)?$/;

const postsPath = join(BOT_DIR, 'POSTS.json');

let raw: string;
try {
  raw = readFileSync(postsPath, 'utf8');
} catch (err) {
  fail(`could not read ${postsPath}: ${(err as Error).message}`);
}

let parsed: unknown;
try {
  parsed = JSON.parse(raw);
} catch (err) {
  fail(`not valid JSON: ${(err as Error).message}`);
}

const posts = (parsed as { posts?: unknown }).posts;
if (!Array.isArray(posts)) {
  fail('expected an object with a "posts" array');
}
if (posts.length < 1 || posts.length > 4) {
  fail(`expected 1 to 4 posts, found ${posts.length}`);
}

let account: string | null = null;
const seenIds = new Set<string>();
const canonical: string[] = [];

for (const entry of posts) {
  if (typeof entry !== 'string') {
    fail('every post entry must be a string address');
  }
  const match = STATUS_ADDRESS.exec(entry.trim());
  if (match === null) {
    fail(`not an X status address: ${entry}`);
  }
  const handle = match[1].toLowerCase();
  const id = match[2];
  if (id.length > 1 && id.startsWith('0')) {
    fail(`post id ${id} has a leading zero and is not a real X id`);
  }
  if (handle === 'makefunai') {
    fail('a post of @makefunai itself cannot be entered');
  }
  if (account === null) {
    account = handle;
  } else if (handle !== account) {
    fail(`posts must all come from one account, found @${account} and @${handle}`);
  }
  if (seenIds.has(id)) {
    fail(`post id ${id} is listed twice`);
  }
  seenIds.add(id);
  canonical.push(`https://x.com/${match[1]}/status/${id}`);
}

mkdirSync(OUTPUT_DIR, { recursive: true });
const output = `${JSON.stringify({ posts: canonical }, null, 2)}\n`;
writeFileSync(join(OUTPUT_DIR, 'POSTS.json'), output);
console.log(`validated ${canonical.length} post(s) from @${account}; POSTS.json written to ${OUTPUT_DIR}`);
