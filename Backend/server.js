import fs from "fs";
import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";
import mammoth from "mammoth";
import xlsx from "xlsx";
import express from "express";
import cors from "cors";
import multer from "multer";
import dotenv from "dotenv";
import fetch from "node-fetch";
import pkg from "pg";

dotenv.config();

const { Pool } = pkg;

const app = express();
app.use(cors());
app.use(express.json());

const upload = multer({ dest: "uploads/" });

//  DATABASE CONNECTION
const pool = new Pool({
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  database: process.env.DB_NAME,
});

//  TEST DB
app.get("/test-db", async (req, res) => {
  try {
    const result = await pool.query("SELECT NOW()");
    res.json({ status: "DB Connected", time: result.rows[0] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

//  GROQ FUNCTION
async function callGroq(prompt) {
  try {
    const response = await fetch(
      "https://api.groq.com/openai/v1/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "llama-3.1-8b-instant",
          messages: [
            { role: "system", content: "You are a helpful assistant." },
            { role: "user", content: prompt },
          ],
        }),
      }
    );

    const data = await response.json();

    if (data.error) return "API Error: " + data.error.message;

    return data?.choices?.[0]?.message?.content || "No response from AI";
  } catch (error) {
    console.error("GROQ ERROR:", error);
    return "Error calling AI";
  }
}

//  SIGNUP
app.post("/signup", async (req, res) => {
  try {
    const { name, email, password } = req.body;

    const result = await pool.query(
      "INSERT INTO users(name,email,password) VALUES($1,$2,$3) RETURNING *",
      [name, email, password]
    );

    res.json({ message: "Signup successful", user: result.rows[0] });
  } catch (error) {
    console.error("SIGNUP ERROR:", error.message);
    res.status(500).json({ message: error.message });
  }
});

//  LOGIN
app.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    const result = await pool.query(
      "SELECT * FROM users WHERE email=$1",
      [email]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ message: "User not found" });
    }

    const user = result.rows[0];

    if (user.password !== password) {
      return res.status(401).json({ message: "Wrong password" });
    }

    res.json({ message: "Login successful", user });
  } catch (error) {
    console.error("LOGIN ERROR:", error.message);
    res.status(500).json({ message: error.message });
  }
});

// PROCESS (FIXED)
app.post("/process", upload.single("file"), async (req, res) => {
  try {
    const { text, operation, language, user_id } = req.body;

    let inputText = text || "";

    //  FILE HANDLING (CLEAN)
    if (req.file) {
      const filePath = req.file.path;
      const fileType = req.file.mimetype;

      try {
        // PDF
        if (fileType === "application/pdf") {
          const data = new Uint8Array(fs.readFileSync(filePath));
          const pdf = await pdfjsLib.getDocument({ data }).promise;

          let textContent = "";

          for (let i = 1; i <= pdf.numPages; i++) {
            const page = await pdf.getPage(i);
            const content = await page.getTextContent();

            const strings = content.items.map((item) => item.str);
            textContent += strings.join(" ") + "\n";
          }

          inputText = textContent;
        }

        // EXCEL
        else if (fileType.includes("excel") || fileType.includes("spreadsheetml")) {
          const workbook = xlsx.readFile(filePath);
          const sheet = workbook.Sheets[workbook.SheetNames[0]];
          inputText = xlsx.utils.sheet_to_csv(sheet);
        }

        // WORD
        else if (fileType.includes("word")) {
          const result = await mammoth.extractRawText({ path: filePath });
          inputText = result.value;
        }

        // TEXT
        else if (fileType === "text/plain") {
          inputText = fs.readFileSync(filePath, "utf-8");
        }

        else {
          inputText = "Unsupported file type";
        }

        fs.unlinkSync(filePath);
      } catch (err) {
        console.error("FILE ERROR:", err);
        inputText = "Error reading file";
      }
    }

    if (!inputText || inputText.trim() === "") {
      return res.status(400).json({ message: "No input provided" });
    }

    inputText = inputText.slice(0, 3000);

    let prompt = "";

    if (operation === "summarize") {
      prompt = `Summarize:\n${inputText}`;
    } else if (operation === "elaborate") {
      prompt = `Explain:\n${inputText}`;
    } else if (operation === "translate") {
      prompt = `Translate into ${language}:\n${inputText}`;
    } else {
      return res.status(400).json({ message: "Invalid operation" });
    }

    const result = await callGroq(prompt);

    await pool.query(
      "INSERT INTO history(user_id,operation_type,result) VALUES($1,$2,$3)",
      [user_id, operation, result]
    );

    res.json({ result });
  } catch (error) {
    console.error("PROCESS ERROR:", error.message);
    res.status(500).json({ message: error.message });
  }
});

//  HISTORY
app.get("/history/:user_id", async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT * FROM history WHERE user_id=$1 ORDER BY created_at DESC",
      [req.params.user_id]
    );

    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

app.listen(5000, () => {
  console.log(" Server running on port 5000");
});