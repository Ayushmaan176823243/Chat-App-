import { Server as SocketIOServer, Socket } from "socket.io";
import Conversation from "../modals/Conversation";
import Message from "../modals/Message";

export function registerChatEvents(io: SocketIOServer, socket: Socket) {
  // get Conversation

  socket.on("getConversation", async () => {
    console.log("getConversation Event");
    try {
      const userId = socket.data.userId;
      if (!userId) {
        socket.emit("getConversation", {
          success: false,
          msg: "Unauthorized",
        });
        return;
      }

      // find all conversations where user is a participant

      const conversations = await Conversation.find({
        participants: userId,
      })
        .sort({ updatedAt: -1 })
        .populate({
          path: "lastMessage",
          select: "content senderId attachment createdAt",
        })
        .populate({
          path: "participants",
          select: "name avatar email",
        })
        .lean();

      socket.emit("getConversation", {
        success: true,
        data: conversations,
      });
    } catch (error: any) {
      console.log("getConversation: ", error);
      socket.emit("getConversation", {
        success: false,
        msg: "Failed to Fetch Conversation",
      });
    }
  });

  socket.on("newConversation", async (data) => {
    console.log("🟢 newConversation event received:", data);

    try {
      const { type, participants, name, avatar } = data;
      const createdBy = socket.data.userId;

      // --- 1️⃣ Validation ---
      if (!type || !Array.isArray(participants) || participants.length < 2) {
        throw new Error("Invalid participants or conversation type");
      }

      if (!createdBy) {
        throw new Error("User not authenticated");
      }

      // --- 2️⃣ Handle Direct Chat ---
      if (type === "direct") {
        const existingConversation = await Conversation.findOne({
          type: "direct",
          participants: { $all: participants, $size: 2 },
        })
          .populate({
            path: "participants",
            select: "name avatar email",
          })
          .lean();

        if (existingConversation) {
          console.log("🟡 Existing direct conversation found");
          socket.emit("newConversation", {
            success: true,
            data: { ...existingConversation, isNew: false },
          });
          return;
        }
      }

      // --- 3️⃣ Handle Group Creation ---
      if (type === "group") {
        if (!name || name.trim().length === 0) {
          throw new Error("Group name is required");
        }

        if (participants.length < 2) {
          throw new Error("At least 2 participants required for group");
        }
      }

      // --- 4️⃣ Create Conversation ---
      const conversation = await Conversation.create({
        type,
        participants,
        name: name || "",
        avatar: avatar || null,
        createdBy,
      });

      // --- 5️⃣ Join Online Participants ---
      const connectedSockets = Array.from(io.sockets.sockets.values()).filter(
        (s) => participants.includes(s.data.userId)
      );

      connectedSockets.forEach((sock) => {
        sock.join(conversation._id.toString());
      });

      // --- 6️⃣ Populate Conversation Data ---
      const populatedConversation = await Conversation.findById(
        conversation._id
      )
        .populate({
          path: "participants",
          select: "name avatar email",
        })
        .lean();

      if (!populatedConversation) {
        throw new Error("Failed to populate conversation");
      }

      // --- 7️⃣ Emit to All Members ---
      io.to(conversation._id.toString()).emit("newConversation", {
        success: true,
        data: { ...populatedConversation, isNew: true },
      });

      console.log(
        `✅ ${type === "group" ? "Group" : "Direct"} created successfully`
      );
    } catch (error: any) {
      console.log("❌ newConversation error:", error.message);
      socket.emit("newConversation", {
        success: false,
        msg: error.message || "Failed to create conversation",
      });
    }
  });

  socket.on("newMessage", async (data) => {
    console.log("newMessage event:", data);

    try {
      const message = await Message.create({
        conversationId: data.conversationId,
        SenderId: data.sender.id,
        content: data.content,
        attachement: data.attachement,
      });

      io.to(data.conversationId).emit("newMessage", {
        success: true,
        data: {
          id: message._id,
          content: data.content,
          sender: {
            id: data.sender.id,
            name: data.sender.name,
            avatar: data.sender.avatar,
          },
          attachement: data.attachement,
          createdAt: new Date().toISOString(),
          ConversationId: data.conversationId,
        },
      });
      //update conversation's last message
      await Conversation.findByIdAndUpdate(data.conversationId, {
        lastMessage: message._id,
      });
    } catch (error) {
      console.log("newMessage Error", error);
      socket.emit("newMesage Error", {
        success: false,
        msg: "Failed to send Message",
      });
    }
  });

  socket.on("getMessages", async (data: { conversationId: string }) => {
    console.log("getMessages event:", data);

    try {
      const messages = await Message.find({
        conversationId: data.conversationId,
      })
        .sort({ createdAt: -1 }) // newest first
        .populate<{ SenderId: { _id: string; name: string; avatar: string } }>({
          path: "SenderId",
          select: "name avatar",
        })
        .lean();

      const messageWithSender = messages.map((message) => ({
        ...message,
        id: message._id,
        sender: {
          id: message.SenderId._id,
          name: message.SenderId.name,
          avatar: message.SenderId.avatar,
        },
      }));

      socket.emit("getMessages", {
        success: true,
        data: messageWithSender,
      });
    } catch (error) {
      console.log("getMessages Error", error);
      socket.emit("getMessages", {
        success: false,
        msg: "Failed to fetch Messages",
      });
    }
  });
}
