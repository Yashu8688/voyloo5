# TODO: Integrate Gemini LLMs for News Scraping and Read More Functionality

## Steps to Complete

1. **Update functions/index.js**: Modify the `scrapeUSCISNews` function to use Gemini LLMs for scraping news content instead of Cheerio.
2. **Add new function in functions/index.js**: Create a new Firebase function `getArticleContent` to fetch and extract full article content using Gemini LLMs when "Read More" is clicked.
3. **Modify src/pages/News.js**: Update the News component to handle "Read More" clicks by calling the new `getArticleContent` function and displaying the full content in a modal or new view.
4. **Test the integration**: Ensure the news scraping works and "Read More" fetches article content correctly.
5. **Update dependencies if needed**: Check if any new packages are required for Gemini integration.

## Progress Tracking
- [x] Step 1: Update scrapeUSCISNews function
- [x] Step 2: Add getArticleContent function
- [x] Step 3: Modify News.js component
- [x] Step 4: Test integration
- [x] Step 5: Update dependencies
