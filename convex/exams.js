import { action, mutation, query } from "./_generated/server.js";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { v } from "convex/values";

const genAI = new GoogleGenerativeAI('AIzaSyASSLbMsq_XfSjwNckkGN_B1vctMkoTpI4');

// Action to generate exam questions from PDF content
export const generateExam = action({
  args: {
    fileId: v.string(),
    fileName: v.string(),
    difficulty: v.string(),
    questionCount: v.number(),
    timeLimit: v.number(),
    createdBy: v.string(),
  },
  handler: async (ctx, args) => {
    try {
      // Get document vectors for the selected PDF
      const documents = await ctx.runQuery("quiz:getDocumentVectors", {
        fileId: args.fileId,
      });

      if (!documents || documents.length === 0) {
        throw new Error("No content found for this PDF");
      }

      // Combine all document text content
      const combinedText = documents.map(doc => doc.text).join('\n\n');
      
      // Limit text length to avoid token limits (approximately 20000 characters for exams)
      const maxTextLength = 20000;
      const textContent = combinedText.length > maxTextLength 
        ? combinedText.substring(0, maxTextLength) + "..."
        : combinedText;

      const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });
      
      const prompt = `Based on the following document content, generate ${args.questionCount} comprehensive ${args.difficulty} difficulty mock exam questions suitable for a ${args.timeLimit}-minute exam.

Document Content:
${textContent}

For ${args.difficulty} difficulty:
- Easy: Fundamental concepts, basic recall, and simple understanding
- Medium: Application of concepts, analysis, and problem-solving
- Hard: Complex analysis, synthesis, evaluation, and advanced problem-solving

Create questions that:
1. Cover different sections of the document comprehensively
2. Test various levels of understanding (recall, comprehension, application, analysis)
3. Include different question types for comprehensive assessment
4. Are appropriate for a timed exam format

Include these question types:
- 60% Multiple Choice: Single correct answer from 4 options
- 25% Multiple Select: Multiple correct answers from 4-5 options
- 15% Theory: Open-ended questions requiring written explanations

Format the response as a JSON array where each question has:
- question: The question text (clear and concise for exam format)
- type: "multiple-choice", "multiple-select", or "theory"
- options: Array of options (for multiple-choice: 4 options, for multiple-select: 4-5 options, omit for theory)
- correctAnswer: Letter of correct answer for multiple-choice (A, B, C, or D)
- correctAnswers: Array of correct letters for multiple-select (e.g., ["A", "C"])
- sampleAnswer: Detailed sample answer for theory questions
- explanation: Brief explanation of the answer
- points: Points for this question (multiple-choice: 1, multiple-select: 2, theory: 3)

Return only the JSON array, no additional text. Example format:
[{
  "question": "What is...?",
  "type": "multiple-choice",
  "options": ["Option 1", "Option 2", "Option 3", "Option 4"],
  "correctAnswer": "A",
  "explanation": "This is correct because...",
  "points": 1
}, {
  "question": "Which of the following are...? (Select all that apply)",
  "type": "multiple-select",
  "options": ["Option 1", "Option 2", "Option 3", "Option 4", "Option 5"],
  "correctAnswers": ["A", "C"],
  "explanation": "Options A and C are correct because...",
  "points": 2
}, {
  "question": "Explain the process of...?",
  "type": "theory",
  "sampleAnswer": "The process involves... [detailed explanation]",
  "explanation": "A good answer should include...",
  "points": 3
}]`;

      const result = await model.generateContent(prompt);
      const response = await result.response;
      let text = response.text();
      
      // Clean up the response to extract just the JSON array
      text = text.replace(/```json/g, '').replace(/```/g, '').trim();
      
      let questions;
      try {
        questions = JSON.parse(text);
      } catch (parseError) {
        // If JSON parsing fails, try to extract JSON from the text
        const jsonMatch = text.match(/\[[\s\S]*\]/);
        if (jsonMatch) {
          questions = JSON.parse(jsonMatch[0]);
        } else {
          throw new Error("Failed to parse AI response");
        }
      }

      // Validate questions structure
      if (!Array.isArray(questions) || questions.length === 0) {
        throw new Error("Invalid exam format");
      }

      // Save exam to database
      const examId = await ctx.runMutation("exams:saveExam", {
        fileId: args.fileId,
        fileName: args.fileName,
        difficulty: args.difficulty,
        timeLimit: args.timeLimit,
        questions: questions,
        createdBy: args.createdBy,
        createdAt: Date.now(),
      });

      return {
        success: true,
        examId,
        questions: questions,
      };
    } catch (error) {
      console.error("Error generating exam:", error);
      throw new Error("Failed to generate exam: " + error.message);
    }
  },
});

// Mutation to save exam to database
export const saveExam = mutation({
  args: {
    fileId: v.string(),
    fileName: v.string(),
    difficulty: v.string(),
    timeLimit: v.number(),
    questions: v.array(v.object({
      question: v.string(),
      type: v.string(),
      options: v.optional(v.array(v.string())),
      correctAnswer: v.optional(v.string()),
      correctAnswers: v.optional(v.array(v.string())),
      sampleAnswer: v.optional(v.string()),
      explanation: v.string(),
      points: v.optional(v.number()),
    })),
    createdBy: v.string(),
    createdAt: v.number(),
  },
  handler: async (ctx, args) => {
    return await ctx.db.insert("exams", args);
  },
});

// Query to get exams for a user
export const getUserExams = query({
  args: {
    createdBy: v.string(),
  },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("exams")
      .filter((q) => q.eq(q.field("createdBy"), args.createdBy))
      .order("desc")
      .collect();
  },
});

// Query to get a specific exam by ID
export const getExamById = query({
  args: {
    examId: v.id("exams"),
  },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.examId);
  },
});

// Action to evaluate theory answers using AI
export const evaluateTheoryAnswer = action({
  args: {
    question: v.string(),
    studentAnswer: v.string(),
    sampleAnswer: v.string(),
    maxPoints: v.number(),
  },
  handler: async (ctx, args) => {
    try {
      const model = genAI.getGenerativeModel({ model: "gemini-2.0-flash-exp" });
      
      const prompt = `You are an expert examiner evaluating a student's answer to a theory question.

Question: ${args.question}

Sample/Expected Answer: ${args.sampleAnswer}

Student's Answer: ${args.studentAnswer}

Please evaluate the student's answer and provide:
1. A score out of ${args.maxPoints} points
2. Detailed feedback explaining the score
3. What the student did well
4. What could be improved

Consider:
- Accuracy of content
- Completeness of answer
- Understanding demonstrated
- Clarity of explanation
- Use of relevant examples or details

Respond in JSON format:
{
  "score": number_out_of_${args.maxPoints},
  "percentage": percentage_score,
  "feedback": "detailed_feedback_explanation",
  "strengths": ["strength1", "strength2"],
  "improvements": ["improvement1", "improvement2"],
  "isCorrect": boolean_if_mostly_correct
}`;

      const result = await model.generateContent(prompt);
      const response = await result.response;
      let text = response.text();
      
      // Clean up the response
      text = text.replace(/```json/g, '').replace(/```/g, '').trim();
      
      let evaluation;
      try {
        evaluation = JSON.parse(text);
      } catch (parseError) {
        // If JSON parsing fails, try to extract JSON from the text
        const jsonMatch = text.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          evaluation = JSON.parse(jsonMatch[0]);
        } else {
          throw new Error("Failed to parse AI response");
        }
      }

      return evaluation;
    } catch (error) {
      console.error("Error evaluating theory answer:", error);
      // Return a default evaluation if AI fails
      return {
        score: Math.round(args.maxPoints * 0.5), // Give 50% as default
        percentage: 50,
        feedback: "Unable to evaluate answer automatically. Manual review recommended.",
        strengths: ["Answer provided"],
        improvements: ["Consider providing more detail"],
        isCorrect: false
      };
    }
  },
});
