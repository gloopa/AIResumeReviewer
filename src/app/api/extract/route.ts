import { NextRequest, NextResponse } from "next/server";
import { extractText } from "unpdf";
import { rateLimit, getClientIP } from "@/lib/rate-limit";

// Rate limit: 10 extractions per minute per IP
const RATE_LIMIT_CONFIG = { maxRequests: 10, windowMs: 60 * 1000 };

export async function POST(request: NextRequest) {
  try {
    // Check rate limit
    const clientIP = getClientIP(request);
    const rateLimitResult = rateLimit(`extract:${clientIP}`, RATE_LIMIT_CONFIG);
    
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

    const formData = await request.formData();
    const file = formData.get("file") as File;

    if (!file) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }

    const buffer = await file.arrayBuffer();
    const { text } = await extractText(new Uint8Array(buffer));
    const resumeText = Array.isArray(text) ? text.join("\n") : text;

    return NextResponse.json({ text: resumeText });
  } catch (error) {
    console.error("Error extracting text:", error);
    return NextResponse.json(
      { error: "Failed to extract text" },
      { status: 500 }
    );
  }
}
