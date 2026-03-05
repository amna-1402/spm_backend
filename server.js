require("dotenv").config(); // Load .env
const express = require("express");
const bcrypt = require("bcrypt");
const mysql = require("mysql2");
const cors = require("cors");
const nodemailer = require("nodemailer");
const jwt = require("jsonwebtoken");

const app = express();
app.use(cors());
app.use(express.json());

// ------------------- MySQL Connection -------------------
const db = mysql.createConnection({
  host: process.env.DB_HOST || "localhost",
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "spmrecord",
});

db.connect((err) => {
  if (err) console.log("❌ MySQL connection failed:", err);
  else console.log("✅ MySQL connected successfully");
});

// ------------------- Nodemailer -------------------
const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

transporter.verify((error) => {
  if (error) console.error("❌ Gmail transporter error:", error);
  else console.log("📨 Gmail transporter ready!");
});

// ------------------- Helper Functions -------------------

// 1. OTP Email Function
const sendOtpEmail = (email, otp) => {
  const mailOptions = {
    from: `"SmartPrint Support" <${process.env.EMAIL_USER}>`,
    to: email,
    subject: "Your SmartPrint Verification Code",
    text:
`Dear User,

Thank you for registering with SmartPrint.

Your One-Time Password (OTP) for email verification is:

${otp}

This code is valid for 5 minutes only.
Please do not share this code with anyone for security reasons.

If you did not request this verification, you can safely ignore this email.

Best regards,
SmartPrint Team
support@smartprint.com`,
  };

  transporter.sendMail(mailOptions)
    .then(() => console.log(`📧 OTP email successfully sent to ${email}`))
    .catch((err) => console.error("❌ OTP email failed:", err));
};

// 2. Professional Receipt Email Function
async function sendReceipt(userEmail, details) {
  const mailOptions = {
    from: `"Smart Print Service" <${process.env.EMAIL_USER}>`,
    to: userEmail,
    subject: `Payment Receipt - ${details.doc_name}`,
    html: `
      <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 600px; margin: auto; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);">
        <div style="background-color: #152238; padding: 30px; text-align: center;">
          <h1 style="color: #ffffff; margin: 0; font-size: 24px;">Payment Successful</h1>
          <p style="color: #94a3b8; margin-top: 5px;">Thank you for your business!</p>
        </div>
        <div style="padding: 30px; background-color: #ffffff;">
          <h2 style="color: #1e293b; font-size: 18px; margin-bottom: 20px; border-bottom: 2px solid #f1f5f9; padding-bottom: 10px;">Transaction Details</h2>
          <table style="width: 100%; border-collapse: collapse; line-height: 2.5;">
            <tr>
              <td style="color: #64748b;">Document Name</td>
              <td style="text-align: right; color: #1e293b; font-weight: 600;">${details.doc_name}</td>
            </tr>
            <tr>
              <td style="color: #64748b;">Total Pages</td>
              <td style="text-align: right; color: #1e293b; font-weight: 600;">${details.page_count}</td>
            </tr>
            <tr>
              <td style="color: #64748b;">Print Mode</td>
              <td style="text-align: right; color: #1e293b; font-weight: 600;">${details.color_mode}</td>
            </tr>
            <tr>
              <td style="color: #64748b;">Payment Method</td>
              <td style="text-align: right; color: #1e293b; font-weight: 600;">${details.payment_method}</td>
            </tr>
            <tr style="border-top: 1px solid #f1f5f9;">
              <td style="padding-top: 15px; font-size: 18px; color: #1e293b; font-weight: bold;">Amount Paid</td>
              <td style="padding-top: 15px; text-align: right; font-size: 22px; color: #3498db; font-weight: bold;">Rs ${details.amount}</td>
            </tr>
          </table>
          <div style="margin-top: 30px; padding: 15px; background-color: #f8fafc; border-radius: 8px; text-align: center;">
            <p style="margin: 0; font-size: 12px; color: #94a3b8;">Transaction ID: ${details.transaction_id}</p>
          </div>
        </div>
        <div style="background-color: #f1f5f9; padding: 20px; text-align: center;">
          <p style="margin: 0; font-size: 12px; color: #64748b;">Your document is being processed. You can collect it from the machine.</p>
          <p style="margin: 5px 0 0 0; font-size: 12px; color: #94a3b8;">© 2026 SmartPrint Service</p>
        </div>
      </div>
    `
  };

  return transporter.sendMail(mailOptions);
}

// ------------------- ROUTES -------------------

// ---- Signup (Send OTP) ----
app.post("/signup", async (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password)
    return res.status(400).json({ message: "All fields required" });

  try {
    const [existing] = await db.promise().query(
      "SELECT id FROM users WHERE email=?",
      [email]
    );
    if (existing.length > 0)
      return res.status(400).json({ message: "Email already exists" });

    const otp = Math.floor(100000 + Math.random() * 900000);
    const now = new Date();

    await db.promise().query(
      `INSERT INTO email_otps (name,email,password,otp,created_at)
       VALUES (?,?,?,?,?)
       ON DUPLICATE KEY UPDATE otp=?, created_at=?`,
      [name, email, password, otp, now, otp, now]
    );

    res.status(200).json({ success: true, message: "OTP sent to your email" });
    sendOtpEmail(email, otp);

  } catch (err) {
    console.error("❌ Signup error:", err);
    res.status(500).json({ message: "Signup failed" });
  }
});

// ---- Verify Signup OTP ----
app.post("/verify-signup-otp", async (req, res) => {
  const { email, otp } = req.body;
  if (!email || !otp)
    return res.status(400).json({ message: "Email & OTP required" });

  try {
    const [records] = await db.promise().query(
      "SELECT * FROM email_otps WHERE email=?",
      [email]
    );
    if (records.length === 0)
      return res.status(404).json({ message: "OTP not found" });

    const record = records[0];
    const diff = new Date() - new Date(record.created_at);

    if (diff > 5 * 60 * 1000)
      return res.status(400).json({ message: "OTP expired" });

    if (record.otp != otp)
      return res.status(400).json({ message: "Invalid OTP" });

    const hashedPassword = await bcrypt.hash(record.password, 10);

    await db.promise().query(
      "INSERT INTO users (name,email,password) VALUES (?,?,?)",
      [record.name, record.email, hashedPassword]
    );

    await db.promise().query(
      "DELETE FROM email_otps WHERE email=?",
      [email]
    );

    res.status(201).json({ success: true, message: "User registered" });

  } catch (err) {
    console.error("❌ Verify OTP error:", err);
    res.status(500).json({ message: "Verification failed" });
  }
});

// ---- Login ----
app.post("/login", async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password)
    return res.status(400).json({ message: "Email & password required" });

  try {
    const [users] = await db.promise().query(
      "SELECT * FROM users WHERE email=?",
      [email]
    );
    if (users.length === 0)
      return res.status(401).json({ message: "Invalid credentials" });

    const match = await bcrypt.compare(password, users[0].password);
    if (!match)
      return res.status(401).json({ message: "Invalid credentials" });

    const token = jwt.sign(
      { id: users[0].id, email: users[0].email },
      process.env.JWT_SECRET,
      { expiresIn: "7d" }
    );

    res.status(200).json({
      success: true,
      token,
      user: {
        id: users[0].id,
        name: users[0].name,
        email: users[0].email,
      },
    });

  } catch (err) {
    console.error("❌ Login error:", err);
    res.status(500).json({ message: "Login failed" });
  }
});

// ---- Resend Signup OTP ----
app.post("/resend-signup-otp", async (req, res) => {
  const { email } = req.body;
  if (!email)
    return res.status(400).json({ message: "Email required" });

  try {
    const otp = Math.floor(100000 + Math.random() * 900000);
    const now = new Date();

    await db.promise().query(
      "UPDATE email_otps SET otp=?, created_at=? WHERE email=?",
      [otp, now, email]
    );

    res.status(200).json({ success: true, message: "OTP resent" });
    sendOtpEmail(email, otp);

  } catch (err) {
    console.error("❌ Resend OTP error:", err);
    res.status(500).json({ message: "Server error" });
  }
});

// ---- Save User Payment & Send Receipt ----
app.post("/userpayments", async (req, res) => {
  const {
    user_email,
    doc_name,
    page_count,
    color_mode,
    amount,
    payment_method,
    transaction_id,
    status,
  } = req.body;

  if (!user_email || !doc_name || !amount)
    return res.status(400).json({ message: "Missing fields" });

  const now = new Date();
  const date = now.toISOString().split("T")[0];
  const time = now.toTimeString().split(" ")[0];

  try {
    // 1. Save to Database
    await db.promise().query(
      `INSERT INTO user_payments
      (user_email,doc_name,page_count,color_mode,amount,payment_method,transaction_id,status,date,time)
      VALUES (?,?,?,?,?,?,?,?,?,?)`,
      [
        user_email,
        doc_name,
        page_count,
        color_mode,
        amount,
        payment_method,
        transaction_id,
        status,
        date,
        time,
      ]
    );

    // 2. Send Receipt Email
    try {
      await sendReceipt(user_email, req.body);
      console.log(`📧 Receipt sent to ${user_email}`);
      res.status(200).json({ success: true, message: "Payment saved and email sent" });
    } catch (mailErr) {
      console.error("❌ Email failed but payment saved:", mailErr);
      res.status(200).json({ success: true, message: "Payment saved (Email failed)" });
    }

  } catch (err) {
    console.error("❌ Payment database error:", err);
    res.status(500).json({ message: "Server error" });
  }
});
// ---- Update User Info ----
app.post("/update_user", async (req, res) => {
  const { old_email, new_name, new_email } = req.body;

  if (!old_email || !new_name || !new_email) {
    return res.status(400).json({ message: "All fields are required" });
  }

  try {
    // Database mein user update karein
    const [result] = await db.promise().query(
      "UPDATE users SET name = ?, email = ? WHERE email = ?",
      [new_name, new_email, old_email]
    );

    if (result.affectedRows > 0) {
      res.status(200).json({ success: true, message: "User updated successfully" });
    } else {
      res.status(404).json({ message: "User not found" });
    }
  } catch (err) {
    console.error("❌ Update user error:", err);
    // Agar email already exists ho (Duplicate entry)
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({ message: "Email already in use" });
    }
    res.status(500).json({ message: "Internal server error" });
  }
});

// 1. Send OTP for Profile Update
app.post("/send-update-otp", async (req, res) => {
  const { new_email } = req.body;
  if (!new_email) return res.status(400).json({ message: "Email required" });

  try {
    const otp = Math.floor(100000 + Math.random() * 900000);
    const now = new Date();

    // Sirf 3 columns use karein jo aapke table mein hain
    const query = `
      INSERT INTO email_otps (email, otp, created_at)
      VALUES (?, ?, ?)
      ON DUPLICATE KEY UPDATE otp = ?, created_at = ?
    `;

    await db.promise().query(query, [new_email, otp, now, otp, now]);

    sendOtpEmail(new_email, otp);
    res.status(200).json({ success: true, message: "OTP sent" });

  } catch (err) {
    console.error("❌ DATABASE ERROR:", err.sqlMessage || err);
    res.status(500).json({ success: false, error: err.sqlMessage });
  }
});

// 2. Verify OTP and then Update Database
app.post("/verify-update-info", async (req, res) => {
  const { old_email, new_email, new_name, otp } = req.body;

  try {
    const [records] = await db.promise().query(
      "SELECT * FROM email_otps WHERE email = ?", [new_email]
    );

    if (records.length === 0 || records[0].otp != otp) {
      return res.status(400).json({ message: "Invalid or expired OTP" });
    }

    // OTP sahi hai, ab main users table update karo
    await db.promise().query(
      "UPDATE users SET name = ?, email = ? WHERE email = ?",
      [new_name, new_email, old_email]
    );

    // Delete OTP record
    await db.promise().query("DELETE FROM email_otps WHERE email = ?", [new_email]);

    res.status(200).json({ success: true, message: "Profile updated successfully" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Update failed" });
  }
});

// ---- 1. Get Pending Jobs (Worker ke liye) ----
app.get("/pending-jobs", async (req, res) => {
  try {
    // Sirf wo jobs uthayen jo 'Pending' hain
    const [jobs] = await db.promise().query(
      "SELECT * FROM print_jobs WHERE status = 'Pending'"
    );
    res.status(200).json(jobs);
  } catch (err) {
    console.error("❌ Error fetching pending jobs:", err);
    res.status(500).json({ message: "Error fetching jobs" });
  }
});

// ---- 2. Update Job Status (Jab print ho jaye) ----
app.post("/update-job-status", async (req, res) => {
  const { id, status } = req.body;

  if (!id || !status) {
    return res.status(400).json({ message: "ID and Status required" });
  }

  try {
    await db.promise().query(
      "UPDATE print_jobs SET status = ? WHERE id = ?",
      [status, id]
    );
    console.log(`✅ Job ID ${id} status updated to: ${status}`);
    res.status(200).json({ success: true });
  } catch (err) {
    console.error("❌ Error updating status:", err);
    res.status(500).json({ message: "Update failed" });
  }
});

// ---- Create Print Job (For Printer PC to pick up) ----
app.post("/create-print-job", async (req, res) => {
  const {
    user_email,
    doc_name,
    file_path,
    page_count,
    color_mode,
    amount,
    status,
  } = req.body;

  // Basic validation
  if (!user_email || !doc_name || !file_path) {
    return res.status(400).json({ message: "Missing required print details" });
  }

  try {
    const query = `
      INSERT INTO print_jobs
      (user_email, doc_name, file_path, page_count, color_mode, amount, status)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `;

    await db.promise().query(query, [
      user_email,
      doc_name,
      file_path,
      page_count,
      color_mode,
      amount,
      status || "Pending",
    ]);

    console.log(`🖨️ New print job added: ${doc_name}`);
    res.status(200).json({ success: true, message: "Print job queued successfully" });
  } catch (err) {
    console.error("❌ Print job database error:", err);
    res.status(500).json({ message: "Failed to create print job" });
  }
});
// ------------------- Start Server -------------------
const PORT = process.env.PORT || 3000;
app.listen(PORT, "0.0.0.0", () => {
  console.log(`🚀 Server running on http://0.0.0.0:${PORT}`);
});