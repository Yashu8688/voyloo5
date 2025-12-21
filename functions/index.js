
const functions = require("firebase-functions");
const admin = require("firebase-admin");
const { getStorage } = require("firebase-admin/storage");
const { getFirestore } = require("firebase-admin/firestore");
const axios = require("axios");
const cheerio = require("cheerio");

// Initialize CORS to allow all origins
const cors = require("cors")({ origin: true });

admin.initializeApp();

const db = getFirestore();

// Get API key from environment config. Falls back to provided key if not set.
const DEFAULT_GEMINI_API_KEY = 'AIzaSyAM58xb54sluIVYB0ybMEO2KlmyW1Bt9e8';
const getApiKey = () => {
  const fromEnv = process.env.GEMINI_API_KEY || functions.config().gemini?.api_key;
  if (fromEnv) return fromEnv;
  functions.logger.warn('Using embedded Gemini API key fallback. Consider setting GEMINI_API_KEY in environment.' );
  return DEFAULT_GEMINI_API_KEY;
};

// Extracted scraping logic
async function scrapeNewsFunction() {
  try {
    const GEMINI_API_KEY = getApiKey();

    if (!GEMINI_API_KEY) {
      functions.logger.error("API key not configured for scraping");
      return;
    }

    // Fetch the HTML content from USCIS news page
    const response = await axios.get('https://www.uscis.gov/newsroom/news-releases');
    const htmlContent = response.data;

    // Call Gemini API to extract news items
    let geminiResponse;
    let lastError;
    const maxRetries = 5;
    const baseDelayMs = 1000;

    for (let attempt = 0; attempt < maxRetries; attempt++) {
      try {
        geminiResponse = await axios.post(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${GEMINI_API_KEY}`,
          {
            contents: [{
              parts: [{
                text: `Analyze this HTML page from USCIS news releases. Extract all the latest news items. For each news item, provide the following fields: title, summary, url, date. The date should be in a format that can be parsed as a Date object. Return the data as a valid JSON array of objects. Do not include any other text or explanations, just the JSON array. If no news items are found, return an empty array [].`
              }, {
                text: htmlContent
              }]
            }]
          }
        );
        break; // Success
      } catch (error) {
        lastError = error;

        const status = error.response?.status;
        const retryAfterHeader = error.response?.headers?.['retry-after'];

        if (status === 429) {
          let waitTimeMs = baseDelayMs * Math.pow(2, attempt);
          waitTimeMs += Math.floor(Math.random() * 500);

          if (retryAfterHeader) {
            const parsed = parseInt(retryAfterHeader, 10);
            if (!isNaN(parsed)) {
              waitTimeMs = parsed * 1000;
            }
          }

          const attemptsLeft = maxRetries - attempt - 1;
          if (attemptsLeft > 0) {
            functions.logger.warn(`Rate limited (429) during scraping. Retrying in ${waitTimeMs}ms. Attempts left: ${attemptsLeft}`);
            await new Promise(resolve => setTimeout(resolve, waitTimeMs));
            continue;
          }

          functions.logger.error("Exhausted retries due to rate limiting during scraping", { status, retryAfter: retryAfterHeader });
          return;
        }

        throw error;
      }
    }

    if (!geminiResponse) {
      throw lastError || new Error("Failed to scrape news after retries");
    }

    // Extract and parse the JSON response
    const extractedText = geminiResponse.data.candidates[0].content.parts[0].text.trim();
    let newsItems = [];

    try {
      newsItems = JSON.parse(extractedText);
      if (!Array.isArray(newsItems)) {
        throw new Error("Response is not an array");
      }
    } catch (parseError) {
      functions.logger.error("Failed to parse Gemini response as JSON:", extractedText);
      throw parseError;
    }

    // Process and format news items
    const formattedNewsItems = newsItems.map(item => ({
      title: item.title || 'Untitled',
      summary: item.summary || '',
      url: item.url && item.url.startsWith('http') ? item.url : `https://www.uscis.gov${item.url || ''}`,
      source: 'USCIS News',
      date: item.date ? new Date(item.date).toISOString() : new Date().toISOString(),
      scrapedAt: admin.firestore.FieldValue.serverTimestamp()
    }));

    // Store in Firestore
    const batch = db.batch();
    const newsRef = db.collection('uscis_news');

    // Clear old news
    const oldNews = await newsRef.get();
    oldNews.forEach(doc => {
      batch.delete(doc.ref);
    });

    // Add new news
    formattedNewsItems.forEach(item => {
      const docRef = newsRef.doc();
      batch.set(docRef, item);
    });

    await batch.commit();

    functions.logger.info(`Scraped and stored ${formattedNewsItems.length} news items using Gemini`);
  } catch (error) {
    functions.logger.error('Error scraping USCIS news with Gemini:', error);
  }
}

exports.analyzeDocument = functions.https.onRequest((req, res) => {
  cors(req, res, async () => {
    if (req.method !== "POST") {
      return res.status(405).send("Method Not Allowed");
    }

    try {
      const GEMINI_API_KEY = getApiKey();

      if (!GEMINI_API_KEY) {
        functions.logger.error("API key not configured");
        return res.status(500).send("Gemini API key not configured. Please set GEMINI_API_KEY.");
      }

      const { file, documentType, uid } = req.body;

      if (!file || !documentType || !uid) {
        functions.logger.error("Request failed: Missing required fields", { body: req.body });
        return res.status(400).send("Missing required fields: file, documentType, and uid are required.");
      }

      const parts = file.split(";base64,");
      if (parts.length !== 2) {
        functions.logger.error("Request failed: Invalid file data format", { file: file.substring(0, 100) });
        return res.status(400).send("Invalid file data format. Expected a Base64-encoded data URI.");
      }
      const mimeType = parts[0].split("data:")[1];
      const base64Data = parts[1];

      if (!mimeType || !base64Data) {
        functions.logger.error("Request failed: Could not parse MIME type or data", { file: file.substring(0, 100) });
        return res.status(400).send("Invalid file data format. Could not parse MIME type or data.");
      }

      // Call Gemini API with image data (with improved retry/backoff logic)
      let response;
      let lastError;
      const maxRetries = 5;
      const baseDelayMs = 1000;

      for (let attempt = 0; attempt < maxRetries; attempt++) {
        try {
          response = await axios.post(
            `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${GEMINI_API_KEY}`,
            {
              contents: [{
                parts: [
                  {
                    inlineData: {
                      mimeType: mimeType,
                      data: base64Data
                    }
                  },
                  {
                    text: `Analyze the following document which is a ${documentType}. Extract the document's start or issue date and its expiration date. Return the extracted data in a strict JSON format with two keys: 'startDate' and 'expiryDate'. Use the 'YYYY-MM-DD' format for dates. If a date is not found, return null for that key.`
                  }
                ]
              }]
            }
          );
          break; // Success
        } catch (error) {
          lastError = error;

          const status = error.response?.status;
          const retryAfterHeader = error.response?.headers?.['retry-after'];

          // If rate limited, respect Retry-After header when present, otherwise use exponential backoff with jitter
          if (status === 429) {
            let waitTimeMs = baseDelayMs * Math.pow(2, attempt);
            // Add jitter (0..500ms)
            waitTimeMs += Math.floor(Math.random() * 500);

            if (retryAfterHeader) {
              const parsed = parseInt(retryAfterHeader, 10);
              if (!isNaN(parsed)) {
                // Retry-After may be seconds
                waitTimeMs = parsed * 1000;
              }
            }

            const attemptsLeft = maxRetries - attempt - 1;
            if (attemptsLeft > 0) {
              functions.logger.warn(`Rate limited (429). Retrying in ${waitTimeMs}ms. Attempts left: ${attemptsLeft}`);
              await new Promise(resolve => setTimeout(resolve, waitTimeMs));
              continue; // retry
            }

            // Exhausted retries for 429: return informative 429 to client
            functions.logger.error("Exhausted retries due to rate limiting", { uid, status, retryAfter: retryAfterHeader });
            return res.status(429).send("Analysis rate-limited: please retry later or check your API quota.");
          }

          // For other errors, throw immediately so outer catch can handle/log them
          throw error;
        }
      }

      if (!response) {
        throw lastError || new Error("Failed to analyze document after retries");
      }

      // Extract the analysis from the response
      const analysis = response.data.candidates[0].content.parts[0].text;

      functions.logger.info("Document analysis successful", { uid: uid, analysis: analysis });
      res.status(200).send({ analysis });

    } catch (error) {
      functions.logger.error("Error analyzing document:", error.message, { uid: req.body?.uid });
      res.status(500).send(`Error analyzing document: ${error.message}`);
    }
  });
});

// Scheduled function to scrape and store USCIS news daily using Gemini LLMs
exports.scrapeUSCISNews = functions.pubsub.schedule('0 0 * * *').onRun(async (context) => {
  return scrapeNewsFunction();
});

// HTTP trigger for manual scraping (for testing)
exports.scrapeUSCISNewsHTTP = functions.https.onRequest((req, res) => {
  // Set CORS headers
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.status(204).send('');
    return;
  }

  cors(req, res, async () => {
    try {
      await scrapeNewsFunction();
      res.status(200).send('News scraping completed successfully');
    } catch (error) {
      functions.logger.error('Error in manual scraping:', error);
      res.status(500).send('Error scraping news');
    }
  });
});

// Function to get USCIS news from database
exports.getUSCISNews = functions.https.onRequest((req, res) => {
  // Set CORS headers
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.status(204).send('');
    return;
  }

  cors(req, res, async () => {
    try {
      const newsSnapshot = await db.collection('uscis_news').orderBy('scrapedAt', 'desc').limit(20).get();
      const news = [];

      newsSnapshot.forEach(doc => {
        news.push(doc.data());
      });

      res.status(200).send({ news });
    } catch (error) {
      functions.logger.error('Error fetching USCIS news:', error);
      res.status(500).send('Error fetching news');
    }
  });
});

// Function to get full article content using Gemini LLMs
exports.getArticleContent = functions.https.onRequest((req, res) => {
  // Set CORS headers
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.status(204).send('');
    return;
  }

  cors(req, res, async () => {
    if (req.method !== "POST") {
      return res.status(405).send("Method Not Allowed");
    }

    try {
      const GEMINI_API_KEY = getApiKey();

      if (!GEMINI_API_KEY) {
        functions.logger.error("API key not configured for article content extraction");
        return res.status(500).send("Gemini API key not configured. Please set GEMINI_API_KEY.");
      }

      const { url } = req.body;

      if (!url) {
        functions.logger.error("Request failed: Missing URL", { body: req.body });
        return res.status(400).send("Missing required field: url is required.");
      }

      // Fetch the article HTML content
      let articleResponse;
      try {
        articleResponse = await axios.get(url, { timeout: 10000 }); // 10 second timeout
      } catch (fetchError) {
        if (fetchError.response?.status === 404) {
          functions.logger.warn("Article URL not found (404)", { url });
          return res.status(404).send("Article not found. The URL may be invalid or the article may have been removed.");
        }
        throw fetchError; // Re-throw other errors
      }
      const articleHtml = articleResponse.data;

      // Call Gemini API to extract article content
      let geminiResponse;
      let lastError;
      const maxRetries = 5;
      const baseDelayMs = 1000;

      for (let attempt = 0; attempt < maxRetries; attempt++) {
        try {
          geminiResponse = await axios.post(
            `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${GEMINI_API_KEY}`,
            {
              contents: [{
                parts: [{
                  text: `Analyze this HTML page from a news article. Extract the main article content, including the title, full body text, and any important details. Return the extracted data in a strict JSON format with the following keys: 'title', 'content', 'summary' (a brief summary of the article). The 'content' should be the full article text, cleaned of HTML tags and unnecessary elements. If any field cannot be found, use an empty string for that field. Do not include any other text or explanations, just the JSON object.`
                }, {
                  text: articleHtml
                }]
              }]
            }
          );
          break; // Success
        } catch (error) {
          lastError = error;

          const status = error.response?.status;
          const retryAfterHeader = error.response?.headers?.['retry-after'];

          if (status === 429) {
            let waitTimeMs = baseDelayMs * Math.pow(2, attempt);
            waitTimeMs += Math.floor(Math.random() * 500);

            if (retryAfterHeader) {
              const parsed = parseInt(retryAfterHeader, 10);
              if (!isNaN(parsed)) {
                waitTimeMs = parsed * 1000;
              }
            }

            const attemptsLeft = maxRetries - attempt - 1;
            if (attemptsLeft > 0) {
              functions.logger.warn(`Rate limited (429) during article extraction. Retrying in ${waitTimeMs}ms. Attempts left: ${attemptsLeft}`);
              await new Promise(resolve => setTimeout(resolve, waitTimeMs));
              continue;
            }

            functions.logger.error("Exhausted retries due to rate limiting during article extraction", { url, status, retryAfter: retryAfterHeader });
            return res.status(429).send("Article extraction rate-limited: please retry later or check your API quota.");
          }

          throw error;
        }
      }

      if (!geminiResponse) {
        throw lastError || new Error("Failed to extract article content after retries");
      }

      // Extract and parse the JSON response
      const extractedText = geminiResponse.data.candidates[0].content.parts[0].text.trim();
      let articleData;

      try {
        articleData = JSON.parse(extractedText);
        if (typeof articleData !== 'object' || articleData === null) {
          throw new Error("Response is not an object");
        }
      } catch (parseError) {
        functions.logger.error("Failed to parse Gemini response as JSON:", extractedText);
        throw parseError;
      }

      functions.logger.info("Article content extraction successful", { url });
      res.status(200).send({ article: articleData });

    } catch (error) {
      functions.logger.error("Error extracting article content:", error.message, { url: req.body?.url });
      res.status(500).send(`Error extracting article content: ${error.message}`);
    }
  });
});
