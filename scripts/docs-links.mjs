import { posix } from 'node:path';
import { decodeHTMLStrict } from 'entities';
import { marked } from 'marked';
import GithubSlugger from 'github-slugger';

// These are maintained reader routes. Records and evidence can retain links
// to their original context. Never fetch a URL or open a link target on disk.
const active = new Set(['orientation', 'navigation', 'guide', 'reference',
  'compatibility-route', 'tool-guide', 'authoring-guide']);
const repository = /^https:\/\/(?:github\.com\/khawkins98\/scriptoscope\/(?:blob|tree)|raw\.githubusercontent\.com\/khawkins98\/scriptoscope)\/main\//;

function plainText(tokens) {
  return tokens.map(token => {
    if (token.type === 'html' || token.type === 'image') return '';
    if (token.type === 'text' && !token.tokens) return decodeHTMLStrict(token.text);
    return token.tokens ? plainText(token.tokens) : token.text;
  }).join('');
}

function parsePage(text) {
  const anchors = new Set(), links = new Set();
  const slugger = new GithubSlugger();
  marked.walkTokens(marked.lexer(text), token => {
    if (token.type === 'heading') anchors.add(slugger.slug(plainText(token.tokens)));
    if (token.type === 'link' || token.type === 'image') links.add(token.href);
    if (token.type === 'html') {
      for (const match of token.text.matchAll(/<a\s+(?:name|id)=["']([^"']+)["']/gi)) {
        anchors.add(match[1]);
      }
    }
  });
  return { anchors, links };
}

export function linkErrors(documents, paths) {
  const pages = new Map(), errors = [];
  for (const { path, kind, text } of documents) {
    if (active.has(kind)) pages.set(path, parsePage(text));
  }
  // Git tracks files, but links may point at directories.
  const targets = new Set(['.']);
  for (const path of paths) {
    for (let part = path; !targets.has(part); part = posix.dirname(part)) {
      targets.add(part);
    }
  }
  for (const [source, { links }] of pages) {
    for (const link of links) {
      const local = link.replace(repository, '/');
      if (/^(?:[a-z][\w+.-]*:|\/\/)/i.test(local)) continue;
      const [url, ...parts] = local.split('#');
      let file, anchor;
      try {
        file = decodeURIComponent(url.split('?')[0]);
        anchor = decodeURIComponent(parts.join('#'));
      } catch {
        errors.push(`${source}: invalid URL encoding in ${link}`);
        continue;
      }
      const directory = file.startsWith('/') ? '.' : posix.dirname(source);
      const target = file ? posix.join(directory, file).replace(/\/$/, '') : source;
      if (!targets.has(target)) errors.push(`${source}: missing target ${link}`);
      else if (anchor && pages.has(target) && !pages.get(target).anchors.has(anchor)) {
        errors.push(`${source}: missing anchor ${link}`);
      }
    }
  }
  return errors;
}
