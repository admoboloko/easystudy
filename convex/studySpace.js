import { action, mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { GoogleGenerativeAI } from "@google/generative-ai";

const genAI = new GoogleGenerativeAI('AIzaSyASSLbMsq_XfSjwNckkGN_B1vctMkoTpI4');

// Get user's PDF files
export const getUserPdfs = query({
  args: { createdBy: v.string() },
  handler: async (ctx, args) => {
    const files = await ctx.db
      .query("pdfFiles")
      .filter((q) => q.eq(q.field("createdBy"), args.createdBy))
      .collect();
    
    return files;
  },
});

// Get document vectors for a specific PDF
export const getDocumentVectors = query({
  args: { fileId: v.string() },
  handler: async (ctx, args) => {
    // Try different metadata formats to find the documents
    let documents = await ctx.db
      .query("documents")
      .filter((q) => q.eq(q.field("metadata.fileId"), args.fileId))
      .collect();
    
    // If not found with fileId, try with the fileId as direct metadata
    if (documents.length === 0) {
      documents = await ctx.db
        .query("documents")
        .filter((q) => q.eq(q.field("metadata"), args.fileId))
        .collect();
    }
    
    return documents;
  },
});

// Get or create chat session
export const getChatSession = query({
  args: { 
    fileId: v.string(),
    createdBy: v.string()
  },
  handler: async (ctx, args) => {
    const session = await ctx.db
      .query("chatSessions")
      .filter((q) => 
        q.and(
          q.eq(q.field("fileId"), args.fileId),
          q.eq(q.field("createdBy"), args.createdBy)
        )
      )
      .first();
    
    return session;
  },
});

// Get chat session by ID
export const getChatSessionById = query({
  args: { 
    sessionId: v.id("chatSessions")
  },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.sessionId);
  },
});

// Create new chat session
export const createChatSession = mutation({
  args: {
    fileId: v.string(),
    fileName: v.string(),
    createdBy: v.string(),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    
    const sessionId = await ctx.db.insert("chatSessions", {
      fileId: args.fileId,
      fileName: args.fileName,
      messages: [],
      createdBy: args.createdBy,
      createdAt: now,
      updatedAt: now,
    });
    
    return sessionId;
  },
});

// Add message to chat session
export const addMessage = mutation({
  args: {
    sessionId: v.id("chatSessions"),
    message: v.object({
      id: v.string(),
      role: v.string(),
      content: v.string(),
      timestamp: v.number(),
    }),
  },
  handler: async (ctx, args) => {
    const session = await ctx.db.get(args.sessionId);
    if (!session) {
      throw new Error("Chat session not found");
    }
    
    const updatedMessages = [...session.messages, args.message];
    
    await ctx.db.patch(args.sessionId, {
      messages: updatedMessages,
      updatedAt: Date.now(),
    });
    
    return updatedMessages;
  },
});

// Generate AI response based on PDF content
export const generateAIResponse = action({
  args: {
    sessionId: v.id("chatSessions"),
    userMessage: v.string(),
    fileId: v.string(),
  },
  handler: async (ctx, args) => {
    try {
      // Get relevant document content
      const documents = await ctx.runQuery("studySpace:getDocumentVectors", {
        fileId: args.fileId
      });
      
      if (!documents || documents.length === 0) {
        // Provide a helpful response when no document content is found
        const aiMessageObj = {
          id: `ai_${Date.now()}`,
          role: "assistant",
          content: "I apologize, but it seems this PDF hasn't been fully processed yet. Please make sure the document was uploaded successfully and wait a few moments for processing to complete. Once processed, I'll be able to answer questions about its content. In the meantime, you can try uploading the PDF again or selecting a different document.",
          timestamp: Date.now(),
        };
        
        await ctx.runMutation("studySpace:addMessage", {
          sessionId: args.sessionId,
          message: aiMessageObj,
        });
        
        return {
          success: true,
          message: aiMessageObj.content,
        };
      }
      
      // Get chat session for context
      const session = await ctx.runQuery("studySpace:getChatSessionById", {
        sessionId: args.sessionId
      });
      if (!session) {
        throw new Error("Chat session not found");
      }
      
      // Combine all document texts for context
      const documentContext = documents.map(doc => doc.text).join('\n\n');
      
      // Get recent chat history for context (last 10 messages)
      const recentMessages = session.messages.slice(-10);
      const chatHistory = recentMessages.map(msg => 
        `${msg.role === 'user' ? 'Student' : 'AI Tutor'}: ${msg.content}`
      ).join('\n');
      
      const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });
      
      const prompt = `You are an AI tutor helping a student understand the content from their PDF document. 
      
Based on the following document content, please answer the student's question accurately and helpfully:

DOCUMENT CONTENT:
${documentContext}

RECENT CONVERSATION:
${chatHistory}

STUDENT'S CURRENT QUESTION:
${args.userMessage}

Please provide a comprehensive, educational response that:
1. Directly answers the student's question based on the document content
2. Provides relevant examples or explanations from the document
3. Helps deepen their understanding of the topic
4. Is clear and easy to understand
5. References specific parts of the document when relevant

If the question cannot be answered from the document content, politely explain this and suggest what types of questions you can help with based on the available content.

AI Tutor Response:`;

      const result = await model.generateContent(prompt);
      const response = result.response;
      const aiMessage = response.text();
      
      // Add AI response to chat session
      const aiMessageObj = {
        id: `ai_${Date.now()}`,
        role: "assistant",
        content: aiMessage,
        timestamp: Date.now(),
      };
      
      await ctx.runMutation("studySpace:addMessage", {
        sessionId: args.sessionId,
        message: aiMessageObj,
      });
      
      return {
        success: true,
        message: aiMessage,
      };
      
    } catch (error) {
      console.error("Error generating AI response:", error);
      throw new Error(`Failed to generate response: ${error.message}`);
    }
  },
});

// Get all chat sessions for a user
export const getUserChatSessions = query({
  args: { createdBy: v.string() },
  handler: async (ctx, args) => {
    const sessions = await ctx.db
      .query("chatSessions")
      .filter((q) => q.eq(q.field("createdBy"), args.createdBy))
      .order("desc")
      .collect();
    
    return sessions;
  },
});

// Delete chat session
export const deleteChatSession = mutation({
  args: { sessionId: v.id("chatSessions") },
  handler: async (ctx, args) => {
    await ctx.db.delete(args.sessionId);
  },
});

// Check if PDF has been processed (has document vectors)
export const isPdfProcessed = query({
  args: { fileId: v.string() },
  handler: async (ctx, args) => {
    const documents = await ctx.runQuery("studySpace:getDocumentVectors", {
      fileId: args.fileId
    });
    
    return {
      isProcessed: documents && documents.length > 0,
      documentCount: documents ? documents.length : 0
    };
  },
});
