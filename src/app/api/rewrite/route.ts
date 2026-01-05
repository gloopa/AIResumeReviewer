import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";
import { rateLimit, getClientIP } from "@/lib/rate-limit";

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

// Rate limit: 20 rewrites per minute per IP
const RATE_LIMIT_CONFIG = { maxRequests: 20, windowMs: 60 * 1000 };

export async function POST(request: NextRequest) {
  try {
    // Check rate limit
    const clientIP = getClientIP(request);
    const rateLimitResult = rateLimit(`rewrite:${clientIP}`, RATE_LIMIT_CONFIG);
    
    if (!rateLimitResult.success) {
      return NextResponse.json(
        { error: `Rate limit exceeded. Try again in ${rateLimitResult.resetIn} seconds.` },
        { 
          status: 429,
          headers: {
            "X-RateLimit-Remaining": "0",
            "X-RateLimit-Reset": rateLimitResult.resetIn.toString(),
          }
        }
      );
    }

    const { text, instruction } = await request.json();

    if (!text) {
      return NextResponse.json({ error: "No text provided" }, { status: 400 });
    }

    const prompt = instruction
      ? `${instruction}\n\nText to improve:\n${text}`
      : `Improve this resume text. Make it more impactful, concise, and professional. Use strong action verbs and quantify achievements where possible. Return only the improved text, nothing else.\n\nText:\n${text}`;

    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        {
          role: "system",
          content:
            "You are an expert resume writer. Improve the given text to be more impactful and professional. Return only the improved text.",
        },
        { role: "user", content: prompt },
      ],
      temperature: 0.7,
    });

    return NextResponse.json({
      result: response.choices[0].message.content,
    });
  } catch (error) {
    console.error("Error rewriting:", error);
    return NextResponse.json({ error: "Failed to rewrite" }, { status: 500 });
  }
}
