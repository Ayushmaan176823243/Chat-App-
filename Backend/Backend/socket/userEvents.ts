import { Server as SocketIOServer, Socket } from "socket.io";
import User from "../modals/User";
import { generateToken } from "../utils/token";

export function registerUserEvents(io: SocketIOServer, socket: Socket) {
  socket.on("testSocket", (data) => {
    socket.emit("testSocket", { msg: "RealTime Updates" });
  });

  socket.on(
    "updateProfile",
    async (data: { name?: string; avatar?: string }) => {
      console.log("UpdateProfile event :", data);

      const userId = socket.data.userId;
      if (!userId) {
        return socket.emit("updateProfile", {
          success: false,
          msg: "Unauthorized",
        });
      }
      try {
        const updateUser = await User.findByIdAndUpdate(
          userId,
          {
            name: data.name,
            avatar: data.avatar,
          },
          { new: true } // will return the user with Updated Value
        );
        if (!updateUser) {
          return socket.emit("updateProfile", {
            success: false,
            msg: "User Not Found",
          });
        }

        // generate the Token with update value

        const newToken = generateToken(updateUser);

        socket.emit("updateProfile", {
          success: true,
          data: { token: newToken },
          msg: "Profile Updated Successfully",
        });
      } catch (error) {
        console.log("Error Updating a Profile:", error);
        socket.emit("updateProfile", {
          success: false,
          msg: "Error Updating Profile",
        });
      }
    }
  );
  socket.on("getContacts", async () => {
    try {
      const currentUserId = socket.data.userId;
      if (!currentUserId) {
        socket.emit("getContacts", {
          success: false,
          msg: "Unauthorized",
        });
        return;
      }

      const user = await User.find(
        {
          _id: { $ne: currentUserId },
        },
        { password: 0 } // Exclude password field
      ).lean(); // will fetch js object

      const contacts = user.map((user) => ({
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        avatar: user.avatar || "",
      }));

      socket.emit("getContacts", {
        success: true,
        data: contacts,
      });
    } catch (error: any) {
      console.log("getContacts error:", error);
      socket.emit("getContacts", {
        success: false,
        mdg: "Failed to fetch contacts",
      });
    }
  });
}
