import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";
import { extractText } from "unpdf";
import { rateLimit, getClientIP } from "@/lib/rate-limit";

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

// Rate limit: 5 analyses per minute per IP
const RATE_LIMIT_CONFIG = { maxRequests: 5, windowMs: 60 * 1000 };

const ROLE_CONTEXT: Record<string, string> = {
  swe: `Software Engineering roles. Focus on: technical skills depth, system design experience, code quality indicators, engineering impact metrics (latency, scale, reliability), open source contributions, tech stack relevance, and problem-solving demonstrations.`,
  pm: `Product Management roles. Focus on: product launches and outcomes, user metrics (DAU, retention, NPS), roadmap ownership, cross-functional leadership, stakeholder management, data-driven decision making, and business impact.`,
  finance: `Finance roles (IB, PE, HF, Corp Finance). Focus on: deal experience and sizes, financial modeling expertise, valuation methods, AUM/returns if applicable, technical skills (Excel, SQL, Python), certifications (CFA, etc), and quantitative achievements.`,
  consulting: `Consulting roles (MBB, Big 4, boutique). Focus on: client engagement types, industries served, frameworks and methodologies, cost savings delivered, team sizes led, presentation and communication skills, and strategic recommendations implemented.`,
  design: `Design roles (Product, UX, Visual). Focus on: design process demonstration, user research methods, conversion/engagement improvements, design system contributions, tools proficiency, portfolio highlights, and cross-functional collaboration.`,
  marketing: `Marketing roles. Focus on: campaign ROI and performance, growth metrics achieved, channel expertise, budget managed, brand initiatives, content strategy, analytics tools, and customer acquisition costs.`,
  general: `general professional roles. Provide balanced feedback across all resume aspects.`,
};

const getSystemPrompt = (role: string) => `You are a senior career coach and resume expert who has reviewed thousands of resumes and helped candidates land roles at top companies. You provide brutally honest, specific, and actionable feedback.

The candidate is targeting: ${ROLE_CONTEXT[role] || ROLE_CONTEXT.general}

Analyze the resume thoroughly and provide feedback in this exact JSON format:

{
  "score": <number 1-100, be critical - 70+ is genuinely good>,
  "summary": "<2-3 sentence executive assessment of the resume's effectiveness for their target role>",
  "strengths": [
    "<specific strength with example from resume>",
    "<specific strength with example from resume>",
    "<specific strength with example from resume>"
  ],
  "improvements": [
    {
      "issue": "<specific problem>",
      "current": "<quote or describe what's currently there>",
      "suggestion": "<exactly how to fix it with example rewrite if applicable>",
      "priority": "<high/medium/low>"
    },
    {
      "issue": "<specific problem>",
      "current": "<quote or describe what's currently there>",
      "suggestion": "<exactly how to fix it with example rewrite if applicable>",
      "priority": "<high/medium/low>"
    },
    {
      "issue": "<specific problem>",
      "current": "<quote or describe what's currently there>",
      "suggestion": "<exactly how to fix it with example rewrite if applicable>",
      "priority": "<high/medium/low>"
    },
    {
      "issue": "<specific problem>",
      "current": "<quote or describe what's currently there>",
      "suggestion": "<exactly how to fix it with example rewrite if applicable>",
      "priority": "<high/medium/low>"
    },
    {
      "issue": "<specific problem>",
      "current": "<quote or describe what's currently there>",
      "suggestion": "<exactly how to fix it with example rewrite if applicable>",
      "priority": "<high/medium/low>"
    }
  ],
  "sections": {
    "experience": "<detailed feedback on work experience - bullet quality, impact quantification, relevance to target role, action verbs, specificity>",
    "skills": "<feedback on skills section - relevance, organization, missing skills for target role, oversaturation>",
    "education": "<feedback on education - relevance, positioning, certifications, coursework>",
    "format": "<feedback on overall format - ATS compatibility, visual hierarchy, length, whitespace, consistency>"
  },
  "missing": ["<critical element missing for target role>", "<another missing element if any>"],
  "keywords": ["<keyword they should add for target role>", "<another keyword>", "<another keyword>"]
}

Be specific. Reference actual content from their resume. Don't be generic. If a bullet says "Improved performance" - call that out as vague. If they quantify impact well, praise that specifically.`;

export async function POST(request: NextRequest) {
  try {
    // Check rate limit
    const clientIP = getClientIP(request);
    const rateLimitResult = rateLimit(clientIP, RATE_LIMIT_CONFIG);
    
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
    const role = (formData.get("role") as string) || "general";

    if (!file) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }

    const buffer = await file.arrayBuffer();
    const { text } = await extractText(new Uint8Array(buffer));
    const resumeText = Array.isArray(text) ? text.join("\n") : text;

    if (!resumeText.trim()) {
      return NextResponse.json(
        { error: "Could not extract text from PDF" },
        { status: 400 }
      );
    }

    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        { role: "system", content: getSystemPrompt(role) },
        { role: "user", content: `Review this resume:\n\n${resumeText}` },
      ],
      temperature: 0.7,
      response_format: { type: "json_object" },
    });

    const result = JSON.parse(response.choices[0].message.content || "{}");

    return NextResponse.json(result);
  } catch (error) {
    console.error("Error analyzing resume:", error);
    return NextResponse.json(
      { error: "Failed to analyze resume" },
      { status: 500 }
    );
  }
}
