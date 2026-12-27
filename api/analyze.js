
module.exports = async (req, res) => {
  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Method not allowed."
    });
  }

  try {
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return res.status(500).json({
        error: "Gemini API key is not configured on the server."
      });
    }

    const { systemPrompt, userPrompt } = req.body || {};

    if (
      typeof systemPrompt !== "string" ||
      typeof userPrompt !== "string" ||
      !systemPrompt.trim() ||
      !userPrompt.trim()
    ) {
      return res.status(400).json({
        error: "System prompt or resume details are missing."
      });
    }

    if (userPrompt.length > 50000 || systemPrompt.length > 30000) {
      return res.status(413).json({
        error: "The submitted content is too large."
      });
    }

    const model = "gemini-3.5-flash";

    const endpoint =
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 120000);

    let response;

    try {
      response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: systemPrompt }]
          },
          contents: [{
            role: "user",
            parts: [{ text: userPrompt }]
          }],
          generationConfig: {
            temperature: 0.2,
            maxOutputTokens: 3000,
            responseMimeType: "application/json"
          }
        })
      });
    } finally {
      clearTimeout(timeoutId);
    }

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      return res.status(response.status).json({
        error: data.error?.message ||
          `Gemini request failed (HTTP ${response.status}).`
      });
    }

    const candidate = data.candidates?.[0];
    const parts = candidate?.content?.parts;

    const aiResponse = Array.isArray(parts)
      ? parts.map(part => part.text || "").join("").trim()
      : "";

    if (!aiResponse) {
      return res.status(502).json({
        error: "Gemini returned no text. Please try again."
      });
    }

    return res.status(200).json({
      aiResponse
    });

  } catch (error) {
    console.error("Backend analysis error:", error);

    if (error.name === "AbortError") {
      return res.status(504).json({
        error: "Gemini request timed out. Please try again."
      });
    }

    return res.status(500).json({
      error: "Unable to analyze the resume. Please try again."
    });
  }
};
