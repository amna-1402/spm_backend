const express = require("express");
const mysql = require("mysql2");
const cors = require("cors");
const nodemailer = require("nodemailer");

const app = express();
app.use(cors());
app.use(express.json());

// 🟢 MySQL Connection
const db = mysql.createConnection({
  host: "localhost",
  user: "root",
  password: "",
  database: "spmrecord",
});

db.connect((err) => {
  if (err) {
    console.log("❌ MySQL connection failed:", err);
  } else {
    console.log("✅ MySQL connected successfully");
  }
});

// 🟢 Gmail Transporter (use App Password)
const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: "amna140204@gmail.com", // ✅ your Gmail
    pass: "ctyy xvdx rjcq mrpb",  // ✅ App password (16 chars)
  },
  debug: true, // show all logs
  logger: true,
});

// 🟢 Test transporter connection
transporter.verify((error, success) => {
  if (error) {
    console.error("❌ Gmail transporter error:", error);
  } else {
    console.log("📨 Gmail transporter ready!");
  }
});

// 🟢 Route: User Signup
app.post("/signup", (req, res) => {
  const { name, email, password } = req.body;

  if (!name || !email || !password) {
    return res.status(400).json({ message: "All fields are required" });
  }

  db.query("SELECT * FROM users WHERE email = ?", [email], (err, result) => {
    if (err) {
      console.error("❌ Database error:", err);
      return res.status(500).json({ message: "Database error" });
    }

    if (result.length > 0) {
      return res.status(400).json({ message: "Email already exists" });
    }

    db.query(
      "INSERT INTO users (name, email, password) VALUES (?, ?, ?)",
      [name, email, password],
      (err2) => {
        if (err2) {
          console.error("❌ Signup error:", err2);
          return res.status(500).json({ message: "Signup failed" });
        }

        console.log(`✅ User registered: ${email}`);
        res.status(201).json({ message: "User registered successfully" });
      }
    );
  });
});

// 🟢 Route: User Login
app.post("/login", (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ message: "Email and password required" });
  }

  db.query(
    "SELECT * FROM users WHERE email = ? AND password = ?",
    [email, password],
    (err, result) => {
      if (err) {
        console.error("❌ Login error:", err);
        return res.status(500).json({ message: "Database error" });
      }

      if (result.length === 0) {
        return res.status(401).json({ message: "Invalid email or password" });
      }

      console.log(`✅ Login successful: ${email}`);
      res.status(200).json({
        message: "Login successful",
        user: result[0],
      });
    }
  );
});

// 🟢 Route: Send OTP (Email Verification)
app.post("/send-otp", async (req, res) => {
  const { email } = req.body;

  if (!email) {
    return res.status(400).json({ message: "Email is required" });
  }

  const otp = Math.floor(100000 + Math.random() * 900000);

  try {
    await db
      .promise()
      .query(
        "INSERT INTO email_otps (email, otp) VALUES (?, ?) ON DUPLICATE KEY UPDATE otp = ?",
        [email, otp, otp]
      );

    const mailOptions = {
      from: "amna140204@gmail.com",
      to: email,
      subject: "SmartPrint Verification Code",
      text: `Hello!\n\nYour SmartPrint OTP code is: ${otp}\n\nIt expires in 5 minutes.`,
    };

    console.log("📧 Sending OTP to:", email);

    const info = await transporter.sendMail(mailOptions);
    console.log("✅ OTP Email sent:", info.response);

    res
      .status(200)
      .json({ success: true, message: "OTP sent successfully", otp: otp });
  } catch (error) {
    console.error("❌ Error sending OTP:", error);
    res.status(500).json({
      success: false,
      message: "Email sending failed: " + error.message,
    });
  }
});

// 🟢 Route: Verify OTP
app.post("/verify-otp", (req, res) => {
  const { email, otp } = req.body;

  if (!email || !otp) {
    return res.status(400).json({ message: "Email and OTP required" });
  }

  db.query("SELECT otp FROM email_otps WHERE email = ?", [email], (err, results) => {
    if (err) {
      console.error("❌ Database error:", err);
      return res.status(500).json({ message: "Database error" });
    }

    if (results.length === 0) {
      return res.status(404).json({ message: "Email not found" });
    }

    if (results[0].otp == otp) {
      db.query("DELETE FROM email_otps WHERE email = ?", [email]);
      console.log(`✅ OTP verified: ${email}`);
      res
        .status(200)
        .json({ success: true, message: "OTP verified successfully" });
    } else {
      console.log(`❌ Invalid OTP for ${email}`);
      res.status(400).json({ success: false, message: "Invalid OTP" });
    }
  });
});

// 🟢 Route: Add User Payment Record
app.post("/userpayment", (req, res) => {
  const { user_id, amount, method, transaction_id } = req.body;

  if (!user_id || !amount || !method) {
    return res.status(400).json({ message: "All payment fields are required" });
  }

  db.query(
    "INSERT INTO user_payments (user_id, amount, method, transaction_id) VALUES (?, ?, ?, ?)",
    [user_id, amount, method, transaction_id],
    (err) => {
      if (err) {
        console.error("❌ Payment save error:", err);
        return res.status(500).json({ message: "Failed to save payment" });
      }

      console.log(`💰 Payment saved for user_id: ${user_id}`);
      res.status(201).json({ message: "Payment record saved successfully" });
    }
  );
});

// 🟢 Server Start
app.listen(3000, "0.0.0.0", () => {
  console.log("🚀 Server running on http://0.0.0.0:3000");
});
