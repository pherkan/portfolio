const eleventyNavigationPlugin = require('@11ty/eleventy-navigation');
const syntaxHighlight = require('@11ty/eleventy-plugin-syntaxhighlight');
const sass = require("sass");
const fs = require("fs");
const imageShortcode = require('./src/_11ty/shortcodes/image-shortcode');
const markdownLibrary = require('./src/_11ty/libraries/markdown-library');
const minifyHtml = require('./src/_11ty/utils/minify-html');
const preserveAbbreviations = require('./src/_11ty/utils/preserve-abbreviations');
const markdownFilter = require('./src/_11ty/filters/markdown-filter');
const svgFilter = require('./src/_11ty/filters/svg-filter');
const browserSyncConfig = require('./src/_11ty/utils/browser-sync-config');
const { thumbFilter, writeThumbnails } = require('./src/_11ty/utils/thumbnails');
const { readableDateFilter, machineDateFilter } = require('./src/_11ty/filters/date-filters');

const SASS_COOLDOWN_MS = 10_000;
let lastSassCompile = 0;
let assetVersion = process.env.SOURCE_COMMIT || Date.now().toString(36);

module.exports = function (eleventyConfig) {
  // Plugins
  eleventyConfig.addPlugin(eleventyNavigationPlugin);
  eleventyConfig.addPlugin(syntaxHighlight);

  // Filters
  eleventyConfig.addFilter('markdown', markdownFilter);
  eleventyConfig.addFilter('readableDate', readableDateFilter);
  eleventyConfig.addFilter('machineDate', machineDateFilter);
  eleventyConfig.addFilter('svg', svgFilter);
  eleventyConfig.addFilter('thumb', thumbFilter);
  eleventyConfig.on('eleventy.after', writeThumbnails);
  // Utility: get first <img> src from HTML content
  eleventyConfig.addFilter('firstImageSrc', (content) => {
    if (!content || typeof content !== 'string') return null;
    const match = content.match(/<img[^>]*src=["']([^"']+)["']/i);
    return match ? match[1] : null;
  });
  eleventyConfig.addFilter('take', (collection, count = 3) => {
    if (!Array.isArray(collection)) {
      return [];
    }

    return collection.slice(0, count);
  });
  // Pages Google should not list. They stay crawlable (not blocked in robots.txt) so Google can read their noindex tag.
  const noindexPrefixes = ['/admin/', '/bbq/', '/iftar2026/', '/project-tags/', '/tags/'];
  const isNoindexUrl = (url = '') => url === '/404.html' || noindexPrefixes.some((prefix) => url.startsWith(prefix));
  eleventyConfig.addFilter('isNoindexUrl', isNoindexUrl);

  eleventyConfig.addFilter('isIndexable', (page) => {
    if (!page || page.data?.draft || page.data?.eleventyExcludeFromCollections) {
      return false;
    }

    // Pages without their own URL (such as the external links) have no place in the sitemap
    const url = page.url || '';
    if (!url) {
      return false;
    }
    return !isNoindexUrl(url);
  });
  eleventyConfig.addGlobalData('assetVersion', () => assetVersion);

  // Shortcodes
  eleventyConfig.addNunjucksAsyncShortcode('image', imageShortcode);

  // Libraries
  eleventyConfig.setLibrary('md', markdownLibrary);

  // Merge data instead of overriding
  eleventyConfig.setDataDeepMerge(true);

  // ✅ Automatically Compile SCSS to CSS
  eleventyConfig.on("beforeBuild", () => {
    const now = Date.now();

    if (now - lastSassCompile < SASS_COOLDOWN_MS) {
      return;
    }

    try {
      const result = sass.renderSync({
        file: "src/assets/scss/main.scss",
        outputStyle: "compressed"
      });

      fs.writeFileSync("src/assets/css/main.css", result.css);
      assetVersion = process.env.SOURCE_COMMIT || Date.now().toString(36);
      lastSassCompile = now;
      console.log("✅ SCSS compiled successfully!");
    } catch (error) {
      console.error("❌ SCSS compilation failed:", error);
    }
  });

  // ✅ Ensure CSS and SCSS are properly handled
  eleventyConfig.addPassthroughCopy({ "src/assets/css": "assets/css" });
  eleventyConfig.addWatchTarget('./src/assets/scss/');

  // ✅ Preserve abbreviations before global lowercase CSS is applied
  eleventyConfig.addTransform('preserveAbbreviations', preserveAbbreviations);

  // ✅ Minify HTML output
  eleventyConfig.addTransform('htmlmin', minifyHtml);

  // ✅ Don't process folders with static assets
  eleventyConfig.addPassthroughCopy('./src/favicon.ico');
  eleventyConfig.addPassthroughCopy('./src/admin');
  eleventyConfig.addPassthroughCopy('./src/assets/img');
  eleventyConfig.addPassthroughCopy('./src/assets/audio');
  eleventyConfig.addPassthroughCopy('./src/assets/videos');

  // Collections
  eleventyConfig.addCollection('externalLink', function(collectionApi) {
    return collectionApi.getFilteredByGlob('src/external-links/*.md');
  });

  // ✅ Allow Turbolinks to work in development mode
  eleventyConfig.setBrowserSyncConfig(browserSyncConfig);

  return {
    templateFormats: ['md', 'njk', 'html'],
    markdownTemplateEngine: 'njk',
    htmlTemplateEngine: 'njk',
    dataTemplateEngine: 'njk',
    passthroughFileCopy: true,
    dir: {
      input: 'src',
      layouts: "_layouts"
    },
  };
};
