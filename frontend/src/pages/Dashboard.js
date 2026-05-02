import { useState, useEffect } from "react";
import "../styles/Dashboard.css";

function Dashboard() {
  const [file, setFile] = useState(null);
  const [text, setText] = useState("");
  const [result, setResult] = useState("");
  const [history, setHistory] = useState([]);
  const [language, setLanguage] = useState("Hindi");

  const user_id = localStorage.getItem("user_id");

  // FILE
  const handleFileChange = (e) => {
    setFile(e.target.files[0]);
    setText("");
  };

  // TEXT
  const handleTextChange = (e) => {
    setText(e.target.value);
    setFile(null);
  };

  // FETCH HISTORY
  const fetchHistory = async () => {
    try {
      const res = await fetch(`http://localhost:5000/history/${user_id}`);
      const data = await res.json();
      setHistory(data);
    } catch {
      console.log("Error loading history");
    }
  };

  useEffect(() => {
    fetchHistory();
  }, []);

  // OPERATIONS
  const handleOperation = async (type) => {
    if (!file && !text) {
      alert("Enter text or upload file");
      return;
    }

    const formData = new FormData();
    formData.append("user_id", user_id);
    formData.append("operation", type);
    formData.append("language", language);

    if (file) formData.append("file", file);
    else formData.append("text", text);

    try {
      const res = await fetch("http://localhost:5000/process", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();

      if (res.ok) {
        setResult(data.result);
        fetchHistory();
      } else {
        alert(data.message);
      }
    } catch {
      alert("Server error");
    }
  };

  return (
    <div className="dashboard-container">

      <h1>📊 Intelligent Data System</h1>

      <div className="input-section">

        <div className="card">
          <label>Upload File</label>
          <input type="file" onChange={handleFileChange} />
        </div>

        <div className="card">
          <label>Enter Text</label>
          <textarea
            placeholder="Enter text..."
            value={text}
            onChange={handleTextChange}
          />
        </div>

      </div>

      <div className="actions">
        <button onClick={() => handleOperation("summarize")}>
          Summarize
        </button>

        <button onClick={() => handleOperation("elaborate")}>
          Elaborate
        </button>

        <select onChange={(e) => setLanguage(e.target.value)}>
          <option>Hindi</option>
          <option>Marathi</option>
          <option>Japanese</option>
        </select>

        <button onClick={() => handleOperation("translate")}>
          Translate
        </button>
      </div>

      <div className="result-box">
        <h3>Result</h3>
        <p>{result}</p>
      </div>

      <div className="history">
        <h3>History</h3>

        {history.map((item) => (
          <div key={item.id} className="history-item">
            <b>{item.operation_type}</b>
            <p>{item.result}</p>
          </div>
        ))}

      </div>

    </div>
  );
}

export default Dashboard;