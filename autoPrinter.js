const printer = require("pdf-to-printer");
const axios = require("axios");

const BASE_URL = "http://localhost:3000";

async function checkJobs() {
  try {
    console.log("🔍 Checking for pending print jobs...");

    // UPDATE: Ab hum naye route '/pending-jobs' se data le rahe hain
    const response = await axios.get(`${BASE_URL}/pending-jobs`);
    const pendingJobs = response.data;

    if (!pendingJobs || pendingJobs.length === 0) {
      console.log("No pending jobs found.");
      return;
    }

    for (let job of pendingJobs) {
      if (!job.file_path) {
        console.error(`❌ Error: File path missing for job ID ${job.id}`);
        continue;
      }

      console.log(`🖨️ Printing: ${job.doc_name} from ${job.file_path}`);

      try {
        // Physical Printer Command
        await printer.print(job.file_path, {
          printer: "HP LaserJet 1020"
        });

        // Status update karein taake dobara print na ho
        await axios.post(`${BASE_URL}/update-job-status`, {
          id: job.id,
          status: "Completed"
        });

        console.log(`✅ Success: ${job.doc_name} printed and status updated.`);
      } catch (printError) {
        console.error(`❌ Printer Error for ${job.doc_name}:`, printError.message);
      }
    }
  } catch (error) {
    console.error("❌ Error fetching jobs:", error.message);
  }
}

console.log("🚀 Auto-Printer Worker Started (Checking every 5s)...");
setInterval(checkJobs, 5000);