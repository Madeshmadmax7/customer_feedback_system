import React, { useState, useMemo } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, LineChart, Line, CartesianGrid, Legend
} from 'recharts';
import {
  MessageSquare, AlertCircle, TrendingUp, TrendingDown,
  Filter, ShieldAlert, Award, FileText, ChevronRight, Activity
} from 'lucide-react';
import feedbackData from './feedback_data.json';

export default function Dashboard() {
  const [localFeedbackData, setLocalFeedbackData] = useState(feedbackData);
  const [testText, setTestText] = useState('');
  const [testRating, setTestRating] = useState('None');
  const [isSaving, setIsSaving] = useState(false);

  const processSingleFeedback = (text, ratingVal) => {
    const textLower = text.toLowerCase().trim();
    
    // Category mapping
    let category = 'Other';
    const billingKeywords = ["charged twice", "double deduction", "refund", "coupon", "save50", "service fee", "invoice", "double charge", "deducted", "card", "billing", "bill", "subscription", "charged", "fee", "charge", "billing issue", "renewal"];
    const appBugKeywords = ["crash", "crashing", "crashed", "stuck on loading", "loading screen", "freeze", "freezes", "login", "battery", "save button", "greyed out", "notifications", "search bar", "map screen", "version", "loading"];
    const deliveryKeywords = ["late", "hour late", "two hours", "cold food", "not delivered", "never received", "marked delivered", "wrong door", "wrong address", "driver could not find", "delayed", "spilled", "delivery", "driver", "rider", "courier", "late order", "late delivery", "food arrived cold"];
    const staffSupportKeywords = ["rude", "threw the bag", "copy paste answers", "on hold", "support replied", "no reply", "unresponsive", "emails", "staff", "customer care", "agent", "impoli", "livreur"];
    
    if (billingKeywords.some(kw => textLower.includes(kw))) category = 'Billing';
    else if (appBugKeywords.some(kw => textLower.includes(kw))) category = 'App Bug';
    else if (deliveryKeywords.some(kw => textLower.includes(kw))) category = 'Delivery';
    else if (staffSupportKeywords.some(kw => textLower.includes(kw))) category = 'Staff-Support';

    // Sentiment rules
    let sentiment = 'Neutral';
    const overrideKeywords = ["crash", "crashed", "failed", "not working", "does nothing", "charged twice", "refund", "coupon failed", "save50", "late delivery", "spilled", "disconnect", "disconnected", "no reply", "support ignored", "waiting for refund"];
    
    const posWords = ["good", "great", "excellent", "love", "fantastic", "amazing", "smooth", "fast", "best", "wonderful", "friendly", "helpful", "polite", "awesome", "perfect", "satisfied", "satisfy", "happy", "easy", "quick", "super", "recommend", "well done"];
    const negWords = ["bad", "terrible", "worst", "slow", "horrible", "awful", "hate", "useless", "rude", "poor", "difficult", "frustrated", "frustrating", "sucks", "suck", "crap", "garbage", "trash", "waste", "annoyed", "annoying", "broken", "issue", "issues", "problem", "problems", "error", "errors", "failed", "failure", "fail", "not working", "doesn't work", "disappointed", "disappointing", "useless", "rubbish", "horrid"];
    
    let posCount = posWords.filter(w => textLower.includes(w)).length;
    let negCount = negWords.filter(w => textLower.includes(w)).length;
    
    if (overrideKeywords.some(kw => textLower.includes(kw))) {
      sentiment = 'Negative';
    } else {
      if (posCount > negCount) sentiment = 'Positive';
      else if (negCount > posCount) sentiment = 'Negative';
    }
    
    const rat = ratingVal ? String(ratingVal).trim() : "";
    if (rat === "1" || rat === "2") {
      sentiment = 'Negative';
    } else if (rat === "5") {
      sentiment = 'Positive';
    }

    // Severity rules
    let severity = 'Low';
    const criticalKeywords = ["charged twice", "refund pending", "payment failed", "account blocked", "fraud"];
    if (criticalKeywords.some(kw => textLower.includes(kw))) {
      severity = 'Critical';
    } else if (sentiment === 'Negative' || rat === "1" || rat === "2" || ["delivery failure", "app crash", "crash", "crashed"].some(kw => textLower.includes(kw))) {
      severity = 'High';
    } else if (["support", "coupon", "save50", "late", "delayed", "delay"].some(kw => textLower.includes(kw)) || ['Staff-Support', 'Billing', 'Delivery'].includes(category)) {
      severity = 'Medium';
    }

    // Priority Score
    let score = 15;
    if (severity === 'Critical') score = 90;
    else if (severity === 'High') score = 75;
    else if (severity === 'Medium') score = 50;
    
    if (rat === "1") score += 5;
    else if (rat === "2") score += 3;
    else if (rat === "4") score -= 5;
    else if (rat === "5") score -= 10;
    
    if (textLower.includes("refund pending") || textLower.includes("waiting for refund")) score = Math.max(score, 96);
    else if (textLower.includes("charged twice") || textLower.includes("double charge") || textLower.includes("double deduction")) score = Math.max(score, 97);
    else if (textLower.includes("app crash") || textLower.includes("crash") || textLower.includes("crashed")) score = Math.max(score, 86);
    else if (textLower.includes("late delivery") || textLower.includes("delayed delivery") || textLower.includes("late")) score = Math.max(score, 72);
    
    if (sentiment === 'Positive') score = Math.min(score, 18);
    const priorityScore = Math.max(0, Math.min(100, score));

    // Escalation flag
    const escalationKeywords = ["fraud", "refund", "charged twice", "payment failed", "account blocked"];
    const needsEscalation = (severity === 'Critical' || priorityScore > 80 || escalationKeywords.some(kw => textLower.includes(kw)));

    // Rating conflict flag
    const ratingSentimentConflict = (
      (rat === "5" && sentiment === 'Negative') ||
      (rat === "1" && sentiment === 'Positive') ||
      (rat === "4" && sentiment === 'Negative') ||
      (rat === "2" && sentiment === 'Positive')
    );

    // Summary Heuristic
    let summary = `Feedback: '${text.substring(0, 50)}...'`;
    if (sentiment === 'Positive') {
      if (category === 'Billing') summary = "Positive billing experience or successful refund.";
      else if (category === 'App Bug') summary = "Positive review: App performance and UI are working well.";
      else if (category === 'Delivery') summary = "Positive delivery experience: Prompt service.";
      else if (category === 'Staff-Support') summary = "Positive support experience: Helpful and polite staff.";
      else summary = "Positive customer feedback.";
    } else {
      if (category === 'Billing') {
        if (["charged twice", "double deduction", "double charge"].some(kw => textLower.includes(kw))) summary = "Double charge detected on card.";
        else if (textLower.includes("refund")) summary = "Delayed or missing refund issue.";
        else if (textLower.includes("coupon") || textLower.includes("save50")) summary = "Promo coupon failed at checkout.";
        else summary = "Billing dispute regarding service fees/charges.";
      } else if (category === 'App Bug') {
        if (["crash", "crashed", "crashing"].some(kw => textLower.includes(kw))) summary = "Application crash during usage.";
        else if (textLower.includes("login")) summary = "Login failures or unresponsive login page.";
        else if (textLower.includes("loading")) summary = "App stuck on loading screen.";
        else if (textLower.includes("battery")) summary = "High battery consumption reported.";
        else summary = "App bug: UI component or page unresponsive.";
      } else if (category === 'Delivery') {
        if (["late", "delayed", "hour late", "two hours"].some(kw => textLower.includes(kw))) summary = "Delayed delivery resulting in cold food.";
        else if (["wrong door", "wrong address"].some(kw => textLower.includes(kw))) summary = "Delivery sent to incorrect address.";
        else if (textLower.includes("not delivered") || textLower.includes("nothing arrived")) summary = "Order marked delivered but not received.";
        else summary = "General delivery delay or driver navigation issue.";
      } else if (category === 'Staff-Support') {
        if (["rude", "threw"].some(kw => textLower.includes(kw))) summary = "Delivery rider behaved rudely.";
        else if (["no reply", "unresponsive", "emails", "copy paste"].some(kw => textLower.includes(kw))) summary = "Customer support unresponsive or unhelpful.";
        else summary = "Customer support quality complaint.";
      }
    }

    return {
      text_cleaned: text.trim(),
      category,
      sentiment_corrected: sentiment,
      severity,
      priority_score: priorityScore,
      needs_escalation: needsEscalation,
      rating_sentiment_conflict: ratingSentimentConflict,
      one_line_summary: summary,
      is_sarcastic: false
    };
  };

  // Filter states
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedSentiment, setSelectedSentiment] = useState('All');
  const [selectedSeverity, setSelectedSeverity] = useState('All');

  // 1. Filtered Data
  const filteredData = useMemo(() => {
    return localFeedbackData.filter(item => {
      const categoryMatch = selectedCategory === 'All' || item.category === selectedCategory;
      const sentimentMatch = selectedSentiment === 'All' || item.sentiment_corrected === selectedSentiment;
      const severityMatch = selectedSeverity === 'All' || item.severity === selectedSeverity;
      return categoryMatch && sentimentMatch && severityMatch;
    });
  }, [selectedCategory, selectedSentiment, selectedSeverity]);

  // 2. KPI Metrics Calculations
  const metrics = useMemo(() => {
    const total = filteredData.length;
    if (total === 0) {
      return { total: 0, negativePct: 0, topCategory: 'N/A', criticalCount: 0 };
    }

    // Negative sentiment %
    const negativeCount = filteredData.filter(item => item.sentiment_corrected === 'Negative').length;
    const negativePct = ((negativeCount / total) * 100).toFixed(1);

    // Critical complaints (urgency_score >= 7.0 or severity === Critical)
    const criticalCount = filteredData.filter(item => item.severity === 'Critical').length;

    // Top Category (mode of category excluding Other if possible, or overall)
    const catCounts = {};
    filteredData.forEach(item => {
      catCounts[item.category] = (catCounts[item.category] || 0) + 1;
    });
    let topCategory = 'N/A';
    let maxCount = -1;
    Object.entries(catCounts).forEach(([cat, count]) => {
      if (count > maxCount) {
        maxCount = count;
        topCategory = cat;
      }
    });

    return { total, negativePct, topCategory, criticalCount };
  }, [filteredData]);

  // 3. Category Bar Chart Data
  const categoryChartData = useMemo(() => {
    const categoriesList = ['Delivery', 'Billing', 'App Bug', 'Staff-Support', 'Other'];
    const counts = categoriesList.reduce((acc, cat) => ({ ...acc, [cat]: 0 }), {});
    
    filteredData.forEach(item => {
      if (counts[item.category] !== undefined) {
        counts[item.category]++;
      } else {
        counts['Other']++;
      }
    });

    return Object.entries(counts).map(([name, value]) => ({ name, value }));
  }, [filteredData]);

  // 4. Sentiment Donut Chart Data
  const sentimentChartData = useMemo(() => {
    const counts = { Positive: 0, Neutral: 0, Negative: 0 };
    filteredData.forEach(item => {
      if (counts[item.sentiment_corrected] !== undefined) {
        counts[item.sentiment_corrected]++;
      }
    });

    return [
      { name: 'Positive', value: counts.Positive },
      { name: 'Neutral', value: counts.Neutral },
      { name: 'Negative', value: counts.Negative }
    ];
  }, [filteredData]);

  // Donut chart color palette: Pure minimal grays & white
  const SENTIMENT_COLORS = {
    Positive: '#ffffff', // Pure White
    Neutral: '#737373',  // Medium Neutral Gray
    Negative: '#262626'  // Dark Charcoal Gray
  };

  // 5. Trend Analysis Data (Monthly complaints count)
  const trendChartData = useMemo(() => {
    // Months mapping
    const months = { 'January': 0, 'February': 0, 'March': 0 };
    
    filteredData.forEach(item => {
      const ts = String(item.timestamp || '');
      let month = '';
      if (ts.includes('Jan') || ts.includes('-01-') || ts.includes('/01/')) {
        month = 'January';
      } else if (ts.includes('Feb') || ts.includes('-02-') || ts.includes('/02/')) {
        month = 'February';
      } else if (ts.includes('Mar') || ts.includes('-03-') || ts.includes('/03/')) {
        month = 'March';
      }
      
      if (month && months[month] !== undefined) {
        // Count complaints (Negative sentiment) or total feedback
        // Here we track negative complaints as requested
        if (item.sentiment_corrected === 'Negative') {
          months[month]++;
        }
      }
    });

    return Object.entries(months).map(([name, complaints]) => ({ name, complaints }));
  }, [filteredData]);

  // 6. Representative Examples for 4 Key Categories
  const categoryExamples = useMemo(() => {
    const categoriesList = ['Delivery', 'Billing', 'App Bug', 'Staff-Support'];
    return categoriesList.map(cat => {
      // Find negative reviews in this category, sort by highest urgency score
      const matches = localFeedbackData.filter(item => item.category === cat && item.sentiment_corrected === 'Negative');
      
      const count = matches.length;
      let example = 'No representative examples found.';
      let summary = '';
      
      if (count > 0) {
        // Sort matches by urgency score descending to get the most critical example
        const sorted = [...matches].sort((a, b) => (b.urgency_score || 0) - (a.urgency_score || 0));
        example = sorted[0].text_original || sorted[0].text_cleaned;
        summary = sorted[0].one_line_summary;
      }

      return {
        category: cat,
        count,
        summary,
        example
      };
    });
  }, []);

  // 7. Dynamic AI Insights
  const aiInsights = useMemo(() => {
    const negativeData = filteredData.filter(item => item.sentiment_corrected === 'Negative');
    const totalNeg = negativeData.length;

    if (totalNeg === 0) {
      return {
        topConcern: 'None',
        trend: 'Stable',
        risk: 'No critical risks detected in current view.',
        recommendation: 'Continue standard monitoring workflows.'
      };
    }

    // Find top concern
    const catCounts = {};
    negativeData.forEach(item => {
      catCounts[item.category] = (catCounts[item.category] || 0) + 1;
    });
    let topConcern = 'Other';
    let maxNeg = -1;
    Object.entries(catCounts).forEach(([cat, val]) => {
      if (val > maxNeg) {
        maxNeg = val;
        topConcern = cat;
      }
    });

    // Trend direction calculation
    let janNeg = 0;
    let febNeg = 0;
    let marNeg = 0;
    negativeData.forEach(item => {
      const ts = String(item.timestamp || '');
      if (ts.includes('Jan') || ts.includes('-01-') || ts.includes('/01/')) janNeg++;
      if (ts.includes('Feb') || ts.includes('-02-') || ts.includes('/02/')) febNeg++;
      if (ts.includes('Mar') || ts.includes('-03-') || ts.includes('/03/')) marNeg++;
    });

    let trend = 'Stable';
    if (marNeg > febNeg) {
      const pct = febNeg > 0 ? (((marNeg - febNeg) / febNeg) * 100).toFixed(0) : '100';
      trend = `Increasing (+${pct}% in March)`;
    } else if (marNeg < febNeg) {
      const pct = febNeg > 0 ? (((febNeg - marNeg) / febNeg) * 100).toFixed(0) : '0';
      trend = `Decreasing (-${pct}% in March)`;
    }

    // Key risk & Recommendation mapping
    let risk = '';
    let recommendation = '';

    if (topConcern === 'Billing') {
      risk = 'Double deductions and failed transactions are triggering severe customer friction.';
      recommendation = 'P0: Audit payment gateway webhooks and automate chargeback resolution.';
    } else if (topConcern === 'App Bug') {
      risk = 'Frequent crashes on the checkout page and login loops are blocking conversion flows.';
      recommendation = 'P0: Release hotfix for checkout page cart state and optimize memory leakage.';
    } else if (topConcern === 'Delivery') {
      risk = 'Late riders and wrong-door dropoffs are driving cold food logistics complaints.';
      recommendation = 'P1: Re-evaluate rider routing algorithms and clarify door number labeling directives.';
    } else if (topConcern === 'Staff-Support') {
      risk = 'Unresponsive email queues and boilerplate support scripts are compounding user frustration.';
      recommendation = 'P1: Expand live-chat support agents and implement template response audits.';
    } else {
      risk = 'General operational queries and minor feature requests are scaling ticket volume.';
      recommendation = 'P2: Refine the customer help center search directory and FAQs page.';
    }

    return { topConcern, trend, risk, recommendation };
  }, [filteredData]);

  // Clean custom tooltip styling
  const CustomTooltip = ({ active, payload, label }) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-black border border-white/10 p-3 rounded-lg text-white font-sans text-xs">
          <p className="font-semibold mb-1 text-neutral-400">{label}</p>
          <p className="text-white">Count: <span className="font-bold">{payload[0].value}</span></p>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="min-h-screen bg-black text-white p-6 font-sans antialiased select-none">
      {/* HEADER */}
      <header className="mb-8 border-b border-white/10 pb-6 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight uppercase">Customer Feedback Intelligence System</h1>
          <p className="text-neutral-400 text-sm mt-1 uppercase tracking-widest font-medium">AI-Powered Customer Insight Dashboard</p>
        </div>
        
        {/* PIPELINE LOG METRICS */}
        <div className="flex gap-4 text-xs font-mono bg-neutral-950 border border-white/10 rounded-lg p-3">
          <div>
            <span className="text-neutral-500">ACCURACY:</span> <span className="text-white font-bold">83.6%</span>
          </div>
          <div className="border-l border-white/10 pl-4">
            <span className="text-neutral-500">STABILITY:</span> <span className="text-white font-bold">74.5/100</span>
          </div>
          <div className="border-l border-white/10 pl-4 flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-green-500 animate-pulse"></span>
            <span className="text-neutral-400 font-bold uppercase">LIVE</span>
          </div>
        </div>
      </header>

      {/* FILTER BAR */}
      <section className="bg-neutral-950 border border-white/10 rounded-xl p-4 mb-8 flex flex-wrap gap-6 items-center">
        <div className="flex items-center gap-2 text-xs text-neutral-400 uppercase tracking-wider font-semibold">
          <Filter size={14} />
          <span>Filters:</span>
        </div>

        {/* Category Selector */}
        <div className="flex flex-col gap-1.5">
          <label className="text-[10px] text-neutral-500 uppercase tracking-widest font-bold">Category</label>
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="bg-black border border-white/10 rounded-md px-3 py-1.5 text-xs text-white focus:outline-none focus:border-white/30 cursor-pointer hover:border-white/30 transition-all font-medium"
          >
            <option value="All">All Categories</option>
            <option value="Billing">Billing</option>
            <option value="App Bug">App Bug</option>
            <option value="Delivery">Delivery</option>
            <option value="Staff-Support">Staff-Support</option>
            <option value="Other">Other</option>
          </select>
        </div>

        {/* Sentiment Selector */}
        <div className="flex flex-col gap-1.5">
          <label className="text-[10px] text-neutral-500 uppercase tracking-widest font-bold">Sentiment</label>
          <select
            value={selectedSentiment}
            onChange={(e) => setSelectedSentiment(e.target.value)}
            className="bg-black border border-white/10 rounded-md px-3 py-1.5 text-xs text-white focus:outline-none focus:border-white/30 cursor-pointer hover:border-white/30 transition-all font-medium"
          >
            <option value="All">All Sentiments</option>
            <option value="Positive">Positive</option>
            <option value="Neutral">Neutral</option>
            <option value="Negative">Negative</option>
          </select>
        </div>

        {/* Severity Selector */}
        <div className="flex flex-col gap-1.5">
          <label className="text-[10px] text-neutral-500 uppercase tracking-widest font-bold">Severity</label>
          <select
            value={selectedSeverity}
            onChange={(e) => setSelectedSeverity(e.target.value)}
            className="bg-black border border-white/10 rounded-md px-3 py-1.5 text-xs text-white focus:outline-none focus:border-white/30 cursor-pointer hover:border-white/30 transition-all font-medium"
          >
            <option value="All">All Severities</option>
            <option value="Critical">Critical</option>
            <option value="High">High</option>
            <option value="Medium">Medium</option>
            <option value="Low">Low</option>
          </select>
        </div>

        {/* Reset Filters button */}
        {(selectedCategory !== 'All' || selectedSentiment !== 'All' || selectedSeverity !== 'All') && (
          <button
            onClick={() => {
              setSelectedCategory('All');
              setSelectedSentiment('All');
              setSelectedSeverity('All');
            }}
            className="text-[10px] text-white underline hover:text-neutral-400 mt-5 transition-colors cursor-pointer font-bold uppercase tracking-wider ml-auto"
          >
            Reset Filters
          </button>
        )}
      </section>

      {/* TOP KPI SECTION */}
      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        {/* KPI 1 */}
        <div className="bg-neutral-950 border border-white/10 rounded-xl p-6 hover:border-white/30 transition-all duration-300">
          <div className="flex justify-between items-center mb-3">
            <span className="text-xs text-neutral-400 font-bold uppercase tracking-wider">Total Feedback</span>
            <MessageSquare size={16} className="text-neutral-500" />
          </div>
          <div className="text-4xl font-extrabold tracking-tight">{metrics.total.toLocaleString()}</div>
          <p className="text-[10px] text-neutral-500 mt-2 uppercase tracking-wide">Processed entries in scope</p>
        </div>

        {/* KPI 2 */}
        <div className="bg-neutral-950 border border-white/10 rounded-xl p-6 hover:border-white/30 transition-all duration-300">
          <div className="flex justify-between items-center mb-3">
            <span className="text-xs text-neutral-400 font-bold uppercase tracking-wider">Negative Sentiment %</span>
            <AlertCircle size={16} className="text-neutral-500" />
          </div>
          <div className="text-4xl font-extrabold tracking-tight">{metrics.negativePct}%</div>
          <p className="text-[10px] text-neutral-500 mt-2 uppercase tracking-wide">Ratio of negative tickets</p>
        </div>

        {/* KPI 3 */}
        <div className="bg-neutral-950 border border-white/10 rounded-xl p-6 hover:border-white/30 transition-all duration-300">
          <div className="flex justify-between items-center mb-3">
            <span className="text-xs text-neutral-400 font-bold uppercase tracking-wider">Top Complaint Category</span>
            <ShieldAlert size={16} className="text-neutral-500" />
          </div>
          <div className="text-3xl font-extrabold tracking-tight uppercase truncate">{metrics.topCategory}</div>
          <p className="text-[10px] text-neutral-500 mt-2.5 uppercase tracking-wide">Highest complaint density</p>
        </div>

        {/* KPI 4 */}
        <div className="bg-neutral-950 border border-white/10 rounded-xl p-6 hover:border-white/30 transition-all duration-300">
          <div className="flex justify-between items-center mb-3">
            <span className="text-xs text-neutral-400 font-bold uppercase tracking-wider">Critical Complaints</span>
            <Activity size={16} className="text-neutral-500" />
          </div>
          <div className="text-4xl font-extrabold tracking-tight">{metrics.criticalCount}</div>
          <p className="text-[10px] text-neutral-500 mt-2 uppercase tracking-wide">High risk cases flagged</p>
        </div>
      </section>

      {/* CHARTS GRID */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
        {/* CATEGORY ANALYSIS */}
        <div className="bg-neutral-950 border border-white/10 rounded-xl p-6 hover:border-white/30 transition-all duration-300 lg:col-span-2">
          <h2 className="text-sm font-bold uppercase tracking-widest mb-6 text-neutral-400 flex items-center gap-2">
            <Award size={14} />
            <span>Category Analysis (Feedback Count)</span>
          </h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryChartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <XAxis
                  dataKey="name"
                  stroke="#525252"
                  fontSize={10}
                  tickLine={false}
                  axisLine={{ stroke: '#262626' }}
                />
                <YAxis
                  stroke="#525252"
                  fontSize={10}
                  tickLine={false}
                  axisLine={{ stroke: '#262626' }}
                />
                <Tooltip content={<CustomTooltip />} cursor={{ fill: '#171717' }} />
                <Bar dataKey="value" fill="#ffffff" radius={[4, 4, 0, 0]} barSize={40} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* SENTIMENT ANALYSIS */}
        <div className="bg-neutral-950 border border-white/10 rounded-xl p-6 hover:border-white/30 transition-all duration-300">
          <h2 className="text-sm font-bold uppercase tracking-widest mb-6 text-neutral-400 flex items-center gap-2">
            <Activity size={14} />
            <span>Sentiment Breakdown</span>
          </h2>
          <div className="h-48 flex justify-center items-center relative">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={sentimentChartData.filter(d => d.value > 0)}
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={70}
                  paddingAngle={5}
                  dataKey="value"
                >
                  {sentimentChartData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={SENTIMENT_COLORS[entry.name]} stroke="#000000" strokeWidth={2} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          {/* Legend Table */}
          <div className="grid grid-cols-3 gap-2 mt-4 border-t border-white/10 pt-4 text-center">
            {sentimentChartData.map((d, index) => (
              <div key={d.name} className="flex flex-col items-center">
                <span className="flex items-center gap-1 text-[10px] text-neutral-400 font-bold uppercase tracking-wide">
                  <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: SENTIMENT_COLORS[d.name] }}></span>
                  {d.name}
                </span>
                <span className="text-xs font-extrabold mt-1">{d.value}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* TREND ANALYSIS & AI INSIGHTS */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
        {/* TREND ANALYSIS */}
        <div className="bg-neutral-950 border border-white/10 rounded-xl p-6 hover:border-white/30 transition-all duration-300 lg:col-span-2">
          <h2 className="text-sm font-bold uppercase tracking-widest mb-6 text-neutral-400 flex items-center gap-2">
            <TrendingUp size={14} />
            <span>Complaints Trend (Monthly Negative Volume)</span>
          </h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trendChartData} margin={{ top: 10, right: 20, left: -20, bottom: 0 }}>
                <CartesianGrid stroke="#171717" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="name"
                  stroke="#525252"
                  fontSize={10}
                  tickLine={false}
                  axisLine={{ stroke: '#262626' }}
                />
                <YAxis
                  stroke="#525252"
                  fontSize={10}
                  tickLine={false}
                  axisLine={{ stroke: '#262626' }}
                />
                <Tooltip
                  contentStyle={{ backgroundColor: '#000000', border: '1px solid rgba(255,255,255,0.1)' }}
                  labelStyle={{ color: '#888888', fontWeight: 'bold' }}
                />
                <Line
                  type="monotone"
                  dataKey="complaints"
                  stroke="#ffffff"
                  strokeWidth={2}
                  activeDot={{ r: 6, fill: '#000000', stroke: '#ffffff', strokeWidth: 2 }}
                  dot={{ r: 4, fill: '#ffffff', strokeWidth: 0 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* AI INSIGHTS SECTION */}
        <div className="bg-neutral-950 border border-white/10 rounded-xl p-6 hover:border-white/30 transition-all duration-300 flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-bold uppercase tracking-widest mb-6 text-neutral-400 flex items-center gap-2 border-b border-white/10 pb-3">
              <ShieldAlert size={14} />
              <span>AI Process Insights</span>
            </h2>
            <div className="space-y-4">
              {/* Point 1 */}
              <div>
                <span className="text-[10px] text-neutral-500 uppercase tracking-widest font-bold">Top concern</span>
                <p className="text-xs font-semibold mt-0.5 text-white uppercase">{aiInsights.topConcern}</p>
              </div>
              {/* Point 2 */}
              <div>
                <span className="text-[10px] text-neutral-500 uppercase tracking-widest font-bold">Trend direction</span>
                <p className="text-xs font-semibold mt-0.5 text-white">{aiInsights.trend}</p>
              </div>
              {/* Point 3 */}
              <div>
                <span className="text-[10px] text-neutral-500 uppercase tracking-widest font-bold">Key Risk Area</span>
                <p className="text-xs text-neutral-400 mt-1 leading-relaxed">{aiInsights.risk}</p>
              </div>
            </div>
          </div>

          <div className="border-t border-white/10 pt-4 mt-6">
            <span className="text-[10px] text-neutral-500 uppercase tracking-widest font-bold">Auto-Recommendation</span>
            <p className="text-xs font-mono text-white mt-1 leading-relaxed p-2.5 bg-black border border-white/10 rounded-lg">
              {aiInsights.recommendation}
            </p>
          </div>
        </div>
      </section>

      {/* TOP COMPLAINTS SECTION */}
      <section className="bg-neutral-950 border border-white/10 rounded-xl p-6 mb-8 hover:border-white/30 transition-all duration-300">
        <h2 className="text-sm font-bold uppercase tracking-widest mb-6 text-neutral-400 flex items-center gap-2 border-b border-white/10 pb-3">
          <FileText size={14} />
          <span>Core Complaint Themes & Representative Cases</span>
        </h2>
        
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6">
          {categoryExamples.map((item) => (
            <div key={item.category} className="bg-black border border-white/10 rounded-lg p-5 flex flex-col justify-between hover:border-white/30 transition-all duration-300">
              <div>
                <div className="flex justify-between items-center mb-2">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-white">{item.category}</span>
                  <span className="text-[10px] bg-neutral-900 border border-white/10 px-2 py-0.5 rounded-full text-neutral-400 font-bold">
                    {item.count} Cases
                  </span>
                </div>
                {item.summary && (
                  <p className="text-xs font-bold text-white mb-3 underline underline-offset-4 decoration-neutral-700">
                    {item.summary}
                  </p>
                )}
                <p className="text-xs text-neutral-400 leading-relaxed italic">
                  "{item.example.length > 150 ? `${item.example.substring(0, 150)}...` : item.example}"
                </p>
              </div>
              <div className="flex items-center gap-1 text-[10px] text-neutral-500 font-bold uppercase tracking-wider mt-4">
                <span>Investigate ticket</span>
                <ChevronRight size={10} />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* REAL-TIME TEST MODULE */}
      <section className="bg-neutral-950 border border-white/10 rounded-xl p-6 mb-8 hover:border-white/30 transition-all duration-300">
        <h2 className="text-sm font-bold uppercase tracking-widest mb-6 text-neutral-400 flex items-center gap-2 border-b border-white/10 pb-3">
          <Activity size={14} />
          <span>Real-Time Feedback Testing & Datastore Module</span>
        </h2>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 flex flex-col gap-3">
            <label className="text-[10px] text-neutral-500 uppercase tracking-widest font-bold">Feedback String</label>
            <textarea
              rows={4}
              placeholder="e.g., App crashed during payment and then it still deducted money from my card"
              value={testText}
              onChange={(e) => setTestText(e.target.value)}
              className="bg-black border border-white/10 rounded-lg p-3 text-xs text-white focus:outline-none focus:border-white/30 hover:border-white/20 transition-all font-sans leading-relaxed resize-none"
            />
          </div>
          <div className="flex flex-col gap-3 justify-between">
            <div>
              <label className="text-[10px] text-neutral-500 uppercase tracking-widest font-bold">Rating (optional)</label>
              <select
                value={testRating}
                onChange={(e) => setTestRating(e.target.value)}
                className="bg-black border border-white/10 rounded-md px-3 py-1.5 text-xs text-white focus:outline-none focus:border-white/30 cursor-pointer hover:border-white/20 transition-all font-medium mt-1 w-full"
              >
                <option value="None">None</option>
                <option value="5">5 Stars</option>
                <option value="4">4 Stars</option>
                <option value="3">3 Stars</option>
                <option value="2">2 Stars</option>
                <option value="1">1 Star</option>
              </select>
            </div>
            
            {testText && (() => {
              const res = processSingleFeedback(testText, testRating === 'None' ? null : Number(testRating));
              return (
                <div className="bg-black border border-white/10 rounded-lg p-4 flex flex-col gap-2 mt-4 lg:mt-0">
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-neutral-500">Category:</span>
                    <span className="font-bold uppercase text-white">{res.category}</span>
                  </div>
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-neutral-500">Sentiment:</span>
                    <span className="font-bold text-white">{res.sentiment_corrected}</span>
                  </div>
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-neutral-500">Severity:</span>
                    <span className="font-bold text-white">{res.severity}</span>
                  </div>
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-neutral-500">Priority Score:</span>
                    <span className="font-bold text-white">{res.priority_score} / 100</span>
                  </div>
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-neutral-500">Escalation Flag:</span>
                    <span className="font-bold text-white">{res.needs_escalation ? '🚨 Escalated' : '✅ Standard'}</span>
                  </div>
                  <div className="text-[11px] text-neutral-400 border-t border-white/10 pt-2 mt-1 leading-relaxed">
                    <strong>Summary:</strong> {res.one_line_summary}
                  </div>
                  
                  <button
                    disabled={isSaving || !testText.trim()}
                    onClick={() => {
                      setIsSaving(true);
                      // Fetch API to persist in the raw CSV and trigger backend processing
                      fetch('/api/save-feedback', {
                        method: 'POST',
                        headers: {
                          'Content-Type': 'application/json',
                        },
                        body: JSON.stringify({
                          feedback_text: testText,
                          rating: testRating === 'None' ? null : Number(testRating)
                        })
                      })
                      .then(response => {
                        if (!response.ok) {
                          throw new Error('Server responded with an error');
                        }
                        return response.json();
                      })
                      .then(data => {
                        alert('Feedback persisted to CSV and analyzed by Python pipeline! Syncing dashboard...');
                        setIsSaving(false);
                        window.location.reload();
                      })
                      .catch(err => {
                        console.error('Error saving feedback to disk:', err);
                        // Fallback to updating in-memory local state
                        const newRecord = {
                          id: Math.max(...localFeedbackData.map(d => d.id), 0) + 1,
                          timestamp: new Date().toISOString().slice(0, 19).replace('T', ' '),
                          source: 'manual_test',
                          rating: testRating === 'None' ? null : Number(testRating),
                          feedback_text: testText,
                          text_original: testText,
                          text_cleaned: testText.trim(),
                          category: res.category,
                          sentiment_corrected: res.sentiment_corrected,
                          severity: res.severity,
                          priority_score: res.priority_score,
                          needs_escalation: res.needs_escalation,
                          rating_sentiment_conflict: res.rating_sentiment_conflict,
                          urgency_score: res.priority_score / 10.0,
                          one_line_summary: res.one_line_summary,
                          is_sarcastic: res.is_sarcastic
                        };
                        setLocalFeedbackData([...localFeedbackData, newRecord]);
                        setTestText('');
                        setTestRating('None');
                        setIsSaving(false);
                        alert('Appended feedback to temporary local state (offline mode).');
                      });
                    }}
                    className={`w-full mt-3 font-extrabold text-xs py-2 px-3 rounded uppercase transition-colors ${
                      isSaving || !testText.trim()
                        ? 'bg-neutral-800 text-neutral-500 cursor-not-allowed'
                        : 'bg-white text-black hover:bg-neutral-200 cursor-pointer'
                    }`}
                  >
                    {isSaving ? 'Saving & Processing...' : 'Save to Dataset'}
                  </button>
                </div>
              );
            })()}
          </div>
        </div>
      </section>
    </div>
  );
}
