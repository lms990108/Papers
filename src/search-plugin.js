const fs = require('fs');
const path = require('path');

function bodyOf(markdown) {
  const withoutFrontMatter = markdown.replace(/^---\r?\n[\s\S]*?\r?\n---/, '');
  return withoutFrontMatter
    .replace(/^import .*$/gm, ' ')
    .replace(/<\/?[A-Za-z][^>]*>/g, ' ')
    .replace(/```/g, ' ')
    .replace(/!\[[^\]]*]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[#>*_~|]/g, ' ')
    .replace(/\$+/g, ' ')
    .replace(/\\[()[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// 공백을 뺀 글자 수를 분당 400자로 나눈다.
function readingMinutes(body) {
  const chars = body.replace(/\s/g, '').length;
  return Math.max(1, Math.round(chars / 400));
}

module.exports = function papersSearch() {
  return {
    name: 'papers-search',
    async allContentLoaded({allContent, actions}) {
      const versions =
        allContent['docusaurus-plugin-content-docs']?.default?.loadedVersions ??
        [];
      const pages = [];
      const minutes = {};
      for (const version of versions) {
        for (const doc of version.docs) {
          if (!doc.source) {
            continue;
          }
          const rel = doc.source.replace(/^@site\//, '');
          const raw = fs.readFileSync(path.join(process.cwd(), rel), 'utf8');
          const body = bodyOf(raw);
          pages.push({
            title: doc.title,
            url: doc.permalink,
            body,
          });
          minutes[doc.permalink] = readingMinutes(body);
        }
      }
      actions.setGlobalData({pages, minutes});
    },
  };
};
