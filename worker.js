export default {
  async fetch(request, env) {
    const allowedOrigin = "https://jonkip24-ops.github.io";
    const origin = request.headers.get("Origin") || "";
    const corsOrigin = origin === allowedOrigin ? allowedOrigin : allowedOrigin;

    const corsHeaders = {
      "Access-Control-Allow-Origin": corsOrigin,
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    };

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    if (request.method !== "POST") {
      return new Response(JSON.stringify({ error: "Method not allowed" }), {
        status: 405,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    try {
      const { system, prompt } = await request.json();
      if (!prompt || typeof prompt !== "string") {
        return new Response(JSON.stringify({ error: "Пустой запрос" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const models = ["gemini-3.8-flash", "gemini-3.8-flash-lite", "gemini-3.5-flash"];
      const payload = JSON.stringify({
        systemInstruction: {
          parts: [{ text: system || "" }],
        },
        contents: [
          {
            role: "user",
            parts: [{ text: prompt }],
          },
        ],
        generationConfig: {
          temperature: 0.45,
          maxOutputTokens: 512,
        },
      });

      let lastError = "Модели временно перегружены, попробуй через минуту";
      let lastStatus = 503;

      for (const model of models) {
        const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${env.GEMINI_API_KEY}`;

        const geminiRes = await fetch(geminiUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: payload,
        });

        const data = await geminiRes.json();

        if (geminiRes.ok) {
          const replyText =
            data.candidates?.[0]?.content?.parts
              ?.map((part) => part.text || "")
              .join("")
              .trim() || "Пустой ответ";

          return new Response(JSON.stringify({ response: replyText }), {
            status: 200,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        lastError = data.error?.message || "Ошибка Gemini API";
        lastStatus = geminiRes.status;

        // Если модель перегружена (503/429) или недоступна (404), пробуем следующую из списка
        if (![404, 429, 500, 503].includes(geminiRes.status)) {
          break;
        }
      }

      return new Response(JSON.stringify({ error: lastError }), {
        status: lastStatus,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    } catch (err) {
      return new Response(JSON.stringify({ error: err.message || "Ошибка сервера" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
  },
};
