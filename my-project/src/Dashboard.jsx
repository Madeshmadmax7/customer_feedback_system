import React, { useState, useMemo } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, LineChart, Line, CartesianGrid, Legend
} from 'recharts';
import {
  MessageSquare, AlertCircle, TrendingUp, TrendingDown,
  Filter, ShieldAlert, Award, FileText, ChevronRight, Activity,
  Search, DollarSign, Users, Grid, RefreshCw, BarChart2, CheckSquare, Square
} from 'lucide-react';
import feedbackData from './feedback_data.json';

export default function Dashboard() {
  const [localFeedbackData, setLocalFeedbackData] = useState(feedbackData);
  const [activeTab, setActiveTab] = useState('analytics');

  // Page 3 State: Explorer Search & Filters
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedSentiment, setSelectedSentiment] = useState('All');
  const [selectedSeverity, setSelectedSeverity] = useState('All');

  // BI tab explorer states
  const [revenuePage, setRevenuePage] = useState(1);
  const [churnPage, setChurnPage] = useState(1);
  const [selectedClusterTab, setSelectedClusterTab] = useState('Payment Issues');
  
  const [testText, setTestText] = useState('');
  const [testRating, setTestRating] = useState('None');
  const [isSaving, setIsSaving] = useState(false);
  const [toast, setToast] = useState(null);
  const [toastTimeoutId, setToastTimeoutId] = useState(null);

  const triggerToast = (message, type = 'info') => {
    if (toastTimeoutId) clearTimeout(toastTimeoutId);
    setToast({ message, type });
    const id = setTimeout(() => {
      setToast(null);
    }, 4500);
    setToastTimeoutId(id);
  };

  // 1. processSingleFeedback Client-side logic for test module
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

    // Revenue Risk calculation simulation
    let revenueRisk = 'Low';
    let revenueRiskScore = 10;
    const criticalKws = ["charged twice", "duplicate payment", "payment failed", "refund pending", "account blocked", "fraud", "double charge"];
    const highKws = ["billing", "subscription", "membership", "charged", "fee", "refund"];
    const mediumKws = ["coupon", "discount", "save50", "promo"];
    
    let revScore = 10;
    if (rat === "1" || rat === "2") revScore += 15;
    if (criticalKws.some(kw => textLower.includes(kw))) {
      revScore = Math.max(revScore, 95);
      if (textLower.includes("charged twice")) revScore = 98;
      else if (textLower.includes("payment failed")) revScore = 92;
      revenueRisk = 'Critical';
      revenueRiskScore = revScore;
    } else if (highKws.some(kw => textLower.includes(kw)) || category === 'Billing') {
      revScore = Math.max(revScore, 75);
      revenueRisk = 'High';
      revenueRiskScore = revScore;
    } else if (mediumKws.some(kw => textLower.includes(kw))) {
      revScore = Math.max(revScore, 55);
      if (textLower.includes("coupon failed")) revScore = 65;
      revenueRisk = 'Medium';
      revenueRiskScore = revScore;
    } else {
      if (textLower.includes("late") || textLower.includes("delay")) revScore = Math.max(revScore, 25);
      if (rat === "5") revScore = Math.min(revScore, 5);
      revenueRisk = 'Low';
      revenueRiskScore = revScore;
    }

    // Churn Risk calculation simulation
    let churnRisk = 'Safe';
    let churnScore = 15;
    const leaveKws = ["never using again", "uninstalling", "switching competitor", "worst service", "deleting app", "cancel subscription", "uninstall", "delete this app", "competitor", "switch to", "cancel my"];
    
    let chScore = 15;
    if (sentiment === 'Negative') chScore += 25;
    if (rat === "1" || rat === "2") chScore += 20;
    
    if (leaveKws.some(kw => textLower.includes(kw))) {
      chScore = Math.max(chScore, 90);
      if (textLower.includes("deleting app") || textLower.includes("uninstall")) chScore = 95;
      churnRisk = 'Likely To Leave';
      churnScore = chScore;
    } else if (chScore >= 40 || sentiment === 'Negative' || textLower.includes("support")) {
      chScore = Math.max(chScore, 60);
      if (textLower.includes("support never responds") || textLower.includes("support ignored")) chScore = 75;
      churnRisk = 'At Risk';
      churnScore = chScore;
    } else {
      if (sentiment === 'Positive') chScore = Math.min(chScore, 15);
      churnRisk = 'Safe';
      churnScore = chScore;
    }

    // Complaint Cluster simulation (sentiment-aware)
    let complaintCluster = 'General Feedback';
    let clusterConfidence = 30;
    
    // Sentiment-aware guard: positive feedback should not go into complaint clusters
    const positiveIndicators = ["thank you", "thanks", "good job", "well done", "excellent", "great service",
                               "amazing", "love", "fantastic", "wonderful", "satisfied", "happy", "helpful",
                               "handled well", "handled my complaint", "resolved", "appreciate"];
    const isPositiveText = positiveIndicators.some(p => textLower.includes(p));
    
    if (sentiment !== 'Positive' && !isPositiveText) {
      if (["charged", "payment", "card", "billing", "fee"].some(k => textLower.includes(k))) {
        complaintCluster = 'Payment Issues';
        clusterConfidence = 50;
      } else if (textLower.includes("refund")) {
        complaintCluster = 'Refund Issues';
        clusterConfidence = 50;
      } else if (["late", "delay", "hour"].some(k => textLower.includes(k))) {
        complaintCluster = 'Delivery Delays';
        clusterConfidence = 50;
      } else if (["cold", "spill", "food", "taste", "drink"].some(k => textLower.includes(k))) {
        complaintCluster = 'Food Quality';
        clusterConfidence = 50;
      } else if (["login", "signin", "password", "loading"].some(k => textLower.includes(k))) {
        complaintCluster = 'Login Problems';
        clusterConfidence = 50;
      } else if (["support", "agent", "ticket", "rude"].some(k => textLower.includes(k))) {
        complaintCluster = 'Support Delays';
        clusterConfidence = 50;
      } else if (["coupon", "promo", "save50", "discount"].some(k => textLower.includes(k))) {
        complaintCluster = 'Coupon Issues';
        clusterConfidence = 50;
      }
    } else {
      complaintCluster = 'General Feedback';
      clusterConfidence = 40;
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
      is_sarcastic: false,
      revenue_risk: revenueRisk,
      revenue_risk_score: revenueRiskScore,
      churn_risk: churnRisk,
      churn_score: churnScore,
      complaint_cluster: complaintCluster,
      cluster_confidence: clusterConfidence
    };
  };

  // 2. Filtered Data for Analytics tab
  const filteredData = useMemo(() => {
    return localFeedbackData.filter(item => {
      const categoryMatch = selectedCategory === 'All' || item.category === selectedCategory;
      const sentimentMatch = selectedSentiment === 'All' || item.sentiment_corrected === selectedSentiment;
      const severityMatch = selectedSeverity === 'All' || item.severity === selectedSeverity;
      return categoryMatch && sentimentMatch && severityMatch;
    });
  }, [localFeedbackData, selectedCategory, selectedSentiment, selectedSeverity]);

  // 3. KPI Metrics Calculations for Analytics
  const metrics = useMemo(() => {
    const total = filteredData.length;
    if (total === 0) {
      return { total: 0, negativePct: 0, topCategory: 'N/A', criticalCount: 0 };
    }

    const negativeCount = filteredData.filter(item => item.sentiment_corrected === 'Negative').length;
    const negativePct = ((negativeCount / total) * 100).toFixed(1);
    const criticalCount = filteredData.filter(item => item.severity === 'Critical').length;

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

  // 4. Category Bar Chart Data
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

  // 5. Sentiment Donut Chart Data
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

  // Grayscale palettes
  const SENTIMENT_COLORS = {
    Positive: '#ffffff',
    Neutral: '#a3a3a3',
    Negative: 'rgba(255,255,255,0.2)'
  };

  // 6. Trend Analysis Data (Monthly complaints count)
  const trendChartData = useMemo(() => {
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
        if (item.sentiment_corrected === 'Negative') {
          months[month]++;
        }
      }
    });

    return Object.entries(months).map(([name, complaints]) => ({ name, complaints }));
  }, [filteredData]);

  // 7. Representative Examples for 4 Key Categories
  const categoryExamples = useMemo(() => {
    const categoriesList = ['Delivery', 'Billing', 'App Bug', 'Staff-Support'];
    return categoriesList.map(cat => {
      const matches = localFeedbackData.filter(item => item.category === cat && item.sentiment_corrected === 'Negative');
      const count = matches.length;
      let example = 'No representative examples found.';
      let summary = '';
      
      if (count > 0) {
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
  }, [localFeedbackData]);

  // 8. Dynamic AI Insights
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
        <div className="bg-black border border-white/20 p-3 rounded-lg text-white font-sans text-xs shadow-2xl z-50">
          <p className="font-extrabold mb-1 text-white uppercase tracking-wider">{label}</p>
          <p className="text-neutral-300">Count: <span className="font-bold text-white text-sm">{payload[0].value}</span></p>
        </div>
      );
    }
    return null;
  };

  // ----------------------------------------------------
  // REVENUE RISK CALCULATIONS
  // ----------------------------------------------------
  const revenueMetrics = useMemo(() => {
    const criticalList = localFeedbackData.filter(d => (d.revenue_risk || 'Low') === 'Critical');
    const highList = localFeedbackData.filter(d => (d.revenue_risk || 'Low') === 'High');
    const totalRiskCount = criticalList.length + highList.length;
    
    const scores = localFeedbackData.map(d => d.revenue_risk_score || 10);
    const avgScore = scores.length > 0 ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1) : '10.0';

    const counts = { Critical: 0, High: 0, Medium: 0, Low: 0 };
    localFeedbackData.forEach(d => {
      const risk = d.revenue_risk || 'Low';
      if (counts[risk] !== undefined) counts[risk]++;
    });

    const chartData = Object.entries(counts).map(([name, value]) => ({ name, value }));
    const tableData = localFeedbackData.filter(d => ['Critical', 'High'].includes(d.revenue_risk || 'Low'))
      .sort((a, b) => (b.revenue_risk_score || 0) - (a.revenue_risk_score || 0));

    return { totalRiskCount, criticalCount: criticalList.length, highCount: highList.length, avgScore, chartData, tableData };
  }, [localFeedbackData]);

  // Paginated high risk revenue list
  const paginatedRevenueData = useMemo(() => {
    const start = (revenuePage - 1) * 6;
    return revenueMetrics.tableData.slice(start, start + 6);
  }, [revenueMetrics.tableData, revenuePage]);

  // ----------------------------------------------------
  // CHURN RISK CALCULATIONS
  // ----------------------------------------------------
  const churnMetrics = useMemo(() => {
    const leaveList = localFeedbackData.filter(d => (d.churn_risk || 'Safe') === 'Likely To Leave');
    const riskList = localFeedbackData.filter(d => (d.churn_risk || 'Safe') === 'At Risk');
    const safeList = localFeedbackData.filter(d => (d.churn_risk || 'Safe') === 'Safe');
    
    const scores = localFeedbackData.map(d => d.churn_score || 15);
    const avgScore = scores.length > 0 ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1) : '15.0';

    const chartData = [
      { name: 'Likely To Leave', value: leaveList.length },
      { name: 'At Risk', value: riskList.length },
      { name: 'Safe', value: safeList.length }
    ];

    const tableData = localFeedbackData.filter(d => ['Likely To Leave', 'At Risk'].includes(d.churn_risk || 'Safe'))
      .sort((a, b) => (b.churn_score || 0) - (a.churn_score || 0));

    return { leaveCount: leaveList.length, riskCount: riskList.length, avgScore, chartData, tableData };
  }, [localFeedbackData]);

  const paginatedChurnData = useMemo(() => {
    const start = (churnPage - 1) * 6;
    return churnMetrics.tableData.slice(start, start + 6);
  }, [churnMetrics.tableData, churnPage]);

  // ----------------------------------------------------
  // COMPLAINT CLUSTERING CALCULATIONS
  // ----------------------------------------------------
  const clusterMetrics = useMemo(() => {
    const counts = {};
    localFeedbackData.forEach(d => {
      const c = d.complaint_cluster || 'General Feedback';
      counts[c] = (counts[c] || 0) + 1;
    });

    const chartData = Object.entries(counts).map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);

    let topCluster = 'General Feedback';
    let maxC = -1;
    Object.entries(counts).forEach(([k, v]) => {
      if (v > maxC) {
        maxC = v;
        topCluster = k;
      }
    });

    return { activeCount: Object.keys(counts).length, topCluster, chartData };
  }, [localFeedbackData]);

  const selectedClusterFeedbacks = useMemo(() => {
    return localFeedbackData.filter(d => (d.complaint_cluster || 'General Feedback') === selectedClusterTab)
      .slice(0, 10);
  }, [localFeedbackData, selectedClusterTab]);

  return (
    <div className="min-h-screen bg-black text-white p-6 font-sans antialiased select-none">
      {/* HEADER */}
      <header className="mb-8 border-b border-white/10 pb-6 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight uppercase">Customer Feedback Intelligence System</h1>
          <p className="text-neutral-200 text-sm mt-1 uppercase tracking-widest font-medium">AI-Powered Customer Insight Dashboard</p>
        </div>
        
        {/* PIPELINE LOG METRICS */}
        <div className="flex gap-4 text-xs font-mono bg-neutral-950 border border-white/10 rounded-lg p-3">
          <div>
            <span className="text-neutral-300">ACCURACY:</span> <span className="text-white font-bold">95.8%</span>
          </div>
          <div className="border-l border-white/10 pl-4">
            <span className="text-neutral-300">STABILITY:</span> <span className="text-white font-bold">74.5/100</span>
          </div>
          <div className="border-l border-white/10 pl-4 flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-green-500 animate-pulse"></span>
            <span className="text-neutral-200 font-bold uppercase">LIVE</span>
          </div>
        </div>
      </header>

      {/* NAVBAR */}
      <nav className="flex flex-wrap gap-4 mb-8 border-b border-white/10 pb-4">
        {[
          { id: 'analytics', label: 'Analytics Dashboard', icon: <MessageSquare size={16} /> },
          { id: 'revenue', label: 'Revenue Risk Detector', icon: <DollarSign size={16} /> },
          { id: 'churn', label: 'Customer Churn Predictor', icon: <Users size={16} /> },
          { id: 'clusters', label: 'Complaint Clustering', icon: <Grid size={16} /> }
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs uppercase font-extrabold tracking-wider transition-all duration-200 border cursor-pointer ${
              activeTab === tab.id
                ? 'bg-white text-black border-white'
                : 'bg-neutral-950 text-neutral-200 border-white/10 hover:border-white/30 hover:text-white'
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
      </nav>

      {/* TAB 1: ANALYTICS DASHBOARD */}
      {activeTab === 'analytics' && (
        <>
          {/* FILTER BAR */}
          <section className="bg-neutral-950 border border-white/10 rounded-xl p-4 mb-8 flex flex-wrap gap-6 items-center">
            <div className="flex items-center gap-2 text-xs text-neutral-200 uppercase tracking-wider font-semibold">
              <Filter size={14} />
              <span>Filters:</span>
            </div>

            {/* Category Selector */}
            <div className="flex flex-col gap-1.5">
              <label className="text-[10px] text-neutral-300 uppercase tracking-widest font-bold">Category</label>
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
              <label className="text-[10px] text-neutral-300 uppercase tracking-widest font-bold">Sentiment</label>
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
              <label className="text-[10px] text-neutral-300 uppercase tracking-widest font-bold">Severity</label>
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
                className="text-[10px] text-white underline hover:text-neutral-200 mt-5 transition-colors cursor-pointer font-bold uppercase tracking-wider ml-auto"
              >
                Reset Filters
              </button>
            )}
          </section>

          {/* TOP KPI SECTION */}
          <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
            <div className="bg-neutral-950 border border-white/10 rounded-xl p-6 hover:border-white/30 transition-all duration-300">
              <div className="flex justify-between items-center mb-3">
                <span className="text-xs text-neutral-200 font-bold uppercase tracking-wider">Total Feedback</span>
                <MessageSquare size={16} className="text-neutral-300" />
              </div>
              <div className="text-4xl font-extrabold tracking-tight">{metrics.total.toLocaleString()}</div>
              <p className="text-[10px] text-neutral-300 mt-2 uppercase tracking-wide">Processed entries in scope</p>
            </div>

            <div className="bg-neutral-950 border border-white/10 rounded-xl p-6 hover:border-white/30 transition-all duration-300">
              <div className="flex justify-between items-center mb-3">
                <span className="text-xs text-neutral-200 font-bold uppercase tracking-wider">Negative Sentiment %</span>
                <AlertCircle size={16} className="text-neutral-300" />
              </div>
              <div className="text-4xl font-extrabold tracking-tight">{metrics.negativePct}%</div>
              <p className="text-[10px] text-neutral-300 mt-2 uppercase tracking-wide">Ratio of negative tickets</p>
            </div>

            <div className="bg-neutral-950 border border-white/10 rounded-xl p-6 hover:border-white/30 transition-all duration-300">
              <div className="flex justify-between items-center mb-3">
                <span className="text-xs text-neutral-200 font-bold uppercase tracking-wider">Top Complaint Category</span>
                <ShieldAlert size={16} className="text-neutral-300" />
              </div>
              <div className="text-3xl font-extrabold tracking-tight uppercase truncate">{metrics.topCategory}</div>
              <p className="text-[10px] text-neutral-300 mt-2.5 uppercase tracking-wide">Highest complaint density</p>
            </div>

            <div className="bg-neutral-950 border border-white/10 rounded-xl p-6 hover:border-white/30 transition-all duration-300">
              <div className="flex justify-between items-center mb-3">
                <span className="text-xs text-neutral-200 font-bold uppercase tracking-wider">Critical Complaints</span>
                <Activity size={16} className="text-neutral-300" />
              </div>
              <div className="text-4xl font-extrabold tracking-tight">{metrics.criticalCount}</div>
              <p className="text-[10px] text-neutral-300 mt-2 uppercase tracking-wide">High risk cases flagged</p>
            </div>
          </section>

          {/* CHARTS GRID */}
          <section className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
            <div className="bg-neutral-950 border border-white/10 rounded-xl p-6 hover:border-white/30 transition-all duration-300 lg:col-span-2">
              <h2 className="text-sm font-bold uppercase tracking-widest mb-6 text-neutral-200 flex items-center gap-2">
                <Award size={14} />
                <span>Category Analysis (Feedback Count)</span>
              </h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={categoryChartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <XAxis dataKey="name" stroke="#ffffff" fontSize={10} tickLine={false} axisLine={{ stroke: 'rgba(255,255,255,0.2)' }} />
                    <YAxis stroke="#ffffff" fontSize={10} tickLine={false} axisLine={{ stroke: 'rgba(255,255,255,0.2)' }} />
                    <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
                    <Bar dataKey="value" fill="#ffffff" radius={[4, 4, 0, 0]} maxBarSize={45}>
                      {categoryChartData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.name === metrics.topCategory ? '#ffffff' : 'rgba(255,255,255,0.2)'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-neutral-950 border border-white/10 rounded-xl p-6 hover:border-white/30 transition-all duration-300">
              <h2 className="text-sm font-bold uppercase tracking-widest mb-6 text-neutral-200 flex items-center gap-2">
                <AlertCircle size={14} />
                <span>Sentiment Breakdown</span>
              </h2>
              <div className="h-48 flex justify-center items-center relative">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={sentimentChartData} cx="50%" cy="50%" innerRadius={55} outerRadius={75} paddingAngle={4} dataKey="value">
                      {sentimentChartData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={SENTIMENT_COLORS[entry.name]} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={{ backgroundColor: '#000000', border: '1px solid rgba(255,255,255,0.2)', borderRadius: '8px' }} itemStyle={{ color: '#ffffff', fontWeight: 'bold' }} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute flex flex-col items-center justify-center">
                  <span className="text-[10px] text-neutral-300 uppercase tracking-widest font-bold">Negative</span>
                  <span className="text-2xl font-extrabold">{metrics.negativePct}%</span>
                </div>
              </div>
              <div className="flex justify-between text-[10px] uppercase font-bold tracking-wider mt-4 border-t border-white/5 pt-4 text-neutral-200">
                <div className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-white"></span>
                  <span>Positive</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-neutral-500"></span>
                  <span>Neutral</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-neutral-900 border border-white/10"></span>
                  <span>Negative</span>
                </div>
              </div>
            </div>
          </section>

          {/* LOWER GRID */}
          <section className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
            <div className="bg-neutral-950 border border-white/10 rounded-xl p-6 hover:border-white/30 transition-all duration-300 lg:col-span-2">
              <h2 className="text-sm font-bold uppercase tracking-widest mb-6 text-neutral-200 flex items-center gap-2">
                <TrendingUp size={14} />
                <span>Historical Trend Analysis (Monthly Complaints)</span>
              </h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={trendChartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <XAxis dataKey="name" stroke="#ffffff" fontSize={10} tickLine={false} axisLine={{ stroke: 'rgba(255,255,255,0.2)' }} />
                    <YAxis stroke="#ffffff" fontSize={10} tickLine={false} axisLine={{ stroke: 'rgba(255,255,255,0.2)' }} />
                    <Tooltip contentStyle={{ backgroundColor: '#000000', border: '1px solid rgba(255,255,255,0.2)', borderRadius: '8px' }} labelStyle={{ color: '#ffffff', fontWeight: 'bold' }} itemStyle={{ color: '#ffffff', fontWeight: 'bold' }} cursor={{fill: 'rgba(255,255,255,0.03)'}} />
                    <Line type="monotone" dataKey="complaints" stroke="#ffffff" strokeWidth={2} activeDot={{ r: 6, fill: '#000000', stroke: '#ffffff', strokeWidth: 2 }} dot={{ r: 4, fill: '#ffffff', strokeWidth: 0 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-neutral-950 border border-white/10 rounded-xl p-6 hover:border-white/30 transition-all duration-300 flex flex-col justify-between">
              <div>
                <h2 className="text-sm font-bold uppercase tracking-widest mb-6 text-neutral-200 flex items-center gap-2 border-b border-white/10 pb-3">
                  <ShieldAlert size={14} />
                  <span>AI Process Insights</span>
                </h2>
                <div className="space-y-4">
                  <div>
                    <span className="text-[10px] text-neutral-300 uppercase tracking-widest font-bold">Top concern</span>
                    <p className="text-xs font-semibold mt-0.5 text-white uppercase">{aiInsights.topConcern}</p>
                  </div>
                  <div>
                    <span className="text-[10px] text-neutral-300 uppercase tracking-widest font-bold">Trend direction</span>
                    <p className="text-xs font-semibold mt-0.5 text-white">{aiInsights.trend}</p>
                  </div>
                  <div>
                    <span className="text-[10px] text-neutral-300 uppercase tracking-widest font-bold">Key Risk Area</span>
                    <p className="text-xs text-neutral-200 mt-1 leading-relaxed">{aiInsights.risk}</p>
                  </div>
                </div>
              </div>
              <div className="border-t border-white/10 pt-4 mt-6">
                <span className="text-[10px] text-neutral-300 uppercase tracking-widest font-bold">Auto-Recommendation</span>
                <p className="text-xs font-mono text-white mt-1 leading-relaxed p-2.5 bg-black border border-white/10 rounded-lg">
                  {aiInsights.recommendation}
                </p>
              </div>
            </div>
          </section>

          {/* TOP COMPLAINTS SECTION */}
          <section className="bg-neutral-950 border border-white/10 rounded-xl p-6 mb-8 hover:border-white/30 transition-all duration-300">
            <h2 className="text-sm font-bold uppercase tracking-widest mb-6 text-neutral-200 flex items-center gap-2 border-b border-white/10 pb-3">
              <FileText size={14} />
              <span>Core Complaint Themes & Representative Cases</span>
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6">
              {categoryExamples.map((item) => (
                <div key={item.category} className="bg-black border border-white/10 rounded-lg p-5 flex flex-col justify-between hover:border-white/30 transition-all duration-300">
                  <div>
                    <div className="flex justify-between items-center mb-2">
                      <span className="text-xs font-extrabold uppercase tracking-wider text-white">{item.category}</span>
                      <span className="text-[10px] bg-neutral-900 border border-white/10 px-2 py-0.5 rounded-full text-neutral-200 font-bold">
                        {item.count} Cases
                      </span>
                    </div>
                    {item.summary && (
                      <p className="text-xs font-bold text-white mb-3 underline underline-offset-4 decoration-neutral-700">
                        {item.summary}
                      </p>
                    )}
                    <p className="text-xs text-neutral-200 leading-relaxed italic">
                      "{item.example.length > 150 ? `${item.example.substring(0, 150)}...` : item.example}"
                    </p>
                  </div>
                  <div className="flex items-center gap-1 text-[10px] text-neutral-300 font-bold uppercase tracking-wider mt-4">
                    <span>Investigate ticket</span>
                    <ChevronRight size={10} />
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* REAL-TIME TEST MODULE */}
          <section className="bg-neutral-950 border border-white/10 rounded-xl p-6 mb-8 hover:border-white/30 transition-all duration-300">
            <h2 className="text-sm font-bold uppercase tracking-widest mb-6 text-neutral-200 flex items-center gap-2 border-b border-white/10 pb-3">
              <Activity size={14} />
              <span>Real-Time Feedback Testing & Datastore Module</span>
            </h2>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 flex flex-col gap-3">
                <label className="text-[10px] text-neutral-300 uppercase tracking-widest font-bold">Feedback String</label>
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
                  <label className="text-[10px] text-neutral-300 uppercase tracking-widest font-bold">Rating (optional)</label>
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
                        <span className="text-neutral-300">Category:</span>
                        <span className="font-bold uppercase text-white">{res.category}</span>
                      </div>
                      <div className="flex justify-between items-center text-xs">
                        <span className="text-neutral-300">Sentiment:</span>
                        <span className="font-bold text-white">{res.sentiment_corrected}</span>
                      </div>
                      <div className="flex justify-between items-center text-xs">
                        <span className="text-neutral-300">Severity:</span>
                        <span className="font-bold text-white">{res.severity}</span>
                      </div>
                      <div className="flex justify-between items-center text-xs">
                        <span className="text-neutral-300">Priority Score:</span>
                        <span className="font-bold text-white">{res.priority_score} / 100</span>
                      </div>
                      <div className="flex justify-between items-center text-xs">
                        <span className="text-neutral-300">Revenue Risk:</span>
                        <span className="font-bold text-white">{res.revenue_risk} ({res.revenue_risk_score}/100)</span>
                      </div>
                      <div className="flex justify-between items-center text-xs">
                        <span className="text-neutral-300">Churn Risk:</span>
                        <span className="font-bold text-white">{res.churn_risk} ({res.churn_score}/100)</span>
                      </div>
                      <div className="flex justify-between items-center text-xs">
                        <span className="text-neutral-300">Escalation Flag:</span>
                        <span className="font-bold text-white">{res.needs_escalation ? '🚨 Escalated' : '✅ Standard'}</span>
                      </div>
                      <div className="text-[11px] text-neutral-200 border-t border-white/10 pt-2 mt-1 leading-relaxed">
                        <strong>Summary:</strong> {res.one_line_summary}
                      </div>
                      
                      <button
                        disabled={isSaving || !testText.trim()}
                        onClick={() => {
                          setIsSaving(true);
                          fetch('/api/save-feedback', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                              feedback_text: testText,
                              rating: testRating === 'None' ? null : Number(testRating)
                            })
                          })
                          .then(response => {
                            if (!response.ok) throw new Error('Server error');
                            return response.json();
                          })
                          .then(data => {
                            triggerToast('Feedback persisted to CSV and analyzed by Python pipeline! Syncing dashboard...', 'success');
                            setIsSaving(false);
                            window.location.reload();
                          })
                          .catch(err => {
                            console.error('Error saving feedback:', err);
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
                              is_sarcastic: res.is_sarcastic,
                              revenue_risk: res.revenue_risk,
                              revenue_risk_score: res.revenue_risk_score,
                              churn_risk: res.churn_risk,
                              churn_score: res.churn_score,
                              complaint_cluster: res.complaint_cluster,
                              cluster_confidence: res.cluster_confidence
                            };
                            setLocalFeedbackData([...localFeedbackData, newRecord]);
                            setTestText('');
                            setTestRating('None');
                            setIsSaving(false);
                            triggerToast('Appended feedback to temporary local state (offline mode).', 'success');
                          });
                        }}
                        className={`w-full mt-3 font-extrabold text-xs py-2 px-3 rounded uppercase transition-colors ${
                          isSaving || !testText.trim()
                            ? 'bg-neutral-800 text-neutral-300 cursor-not-allowed'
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
        </>
      )}

      {/* TAB 2: REVENUE RISK DETECTOR */}
      {activeTab === 'revenue' && (
        <>
          {/* TOP KPI SECTION */}
          <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
            <div className="bg-neutral-950 border border-white/10 rounded-xl p-6 hover:border-white/30 transition-all duration-300">
              <div className="flex justify-between items-center mb-3">
                <span className="text-xs text-neutral-200 font-bold uppercase tracking-wider">Total Revenue Risk Tickets</span>
                <DollarSign size={16} className="text-neutral-300" />
              </div>
              <div className="text-4xl font-extrabold tracking-tight">{revenueMetrics.totalRiskCount}</div>
              <p className="text-[10px] text-neutral-300 mt-2 uppercase tracking-wide">Critical & High Risk complaints</p>
            </div>

            <div className="bg-neutral-950 border border-white/10 rounded-xl p-6 hover:border-white/30 transition-all duration-300">
              <div className="flex justify-between items-center mb-3">
                <span className="text-xs text-neutral-200 font-bold uppercase tracking-wider">Critical Revenue Risk</span>
                <ShieldAlert size={16} className="text-neutral-300" />
              </div>
              <div className="text-4xl font-extrabold tracking-tight text-white">{revenueMetrics.criticalCount}</div>
              <p className="text-[10px] text-neutral-300 mt-2 uppercase tracking-wide">Double charges & failed payments</p>
            </div>

            <div className="bg-neutral-950 border border-white/10 rounded-xl p-6 hover:border-white/30 transition-all duration-300">
              <div className="flex justify-between items-center mb-3">
                <span className="text-xs text-neutral-200 font-bold uppercase tracking-wider">High Revenue Risk</span>
                <AlertCircle size={16} className="text-neutral-300" />
              </div>
              <div className="text-4xl font-extrabold tracking-tight text-white">{revenueMetrics.highCount}</div>
              <p className="text-[10px] text-neutral-300 mt-2 uppercase tracking-wide">Billing & membership issues</p>
            </div>

            <div className="bg-neutral-950 border border-white/10 rounded-xl p-6 hover:border-white/30 transition-all duration-300">
              <div className="flex justify-between items-center mb-3">
                <span className="text-xs text-neutral-200 font-bold uppercase tracking-wider">Average Revenue Risk Score</span>
                <Activity size={16} className="text-neutral-300" />
              </div>
              <div className="text-4xl font-extrabold tracking-tight">{revenueMetrics.avgScore}</div>
              <p className="text-[10px] text-neutral-300 mt-2 uppercase tracking-wide">Average score across dataset</p>
            </div>
          </section>

          <section className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
            {/* Chart */}
            <div className="bg-neutral-950 border border-white/10 rounded-xl p-6 hover:border-white/30 transition-all duration-300">
              <h2 className="text-sm font-bold uppercase tracking-widest mb-6 text-neutral-200 flex items-center gap-2">
                <BarChart2 size={14} />
                <span>Revenue Risk Distribution</span>
              </h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={revenueMetrics.chartData} margin={{ top: 10, right: 10, left: -25, bottom: 0 }}>
                    <XAxis dataKey="name" stroke="#ffffff" fontSize={10} tickLine={false} axisLine={{ stroke: 'rgba(255,255,255,0.2)' }} />
                    <YAxis stroke="#ffffff" fontSize={10} tickLine={false} axisLine={{ stroke: 'rgba(255,255,255,0.2)' }} />
                    <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
                    <Bar dataKey="value" fill="rgba(255,255,255,0.2)" radius={[4, 4, 0, 0]}>
                      {revenueMetrics.chartData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={['Critical', 'High'].includes(entry.name) ? '#ffffff' : 'rgba(255,255,255,0.2)'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* High risk tickets list */}
            <div className="bg-neutral-950 border border-white/10 rounded-xl p-6 hover:border-white/30 transition-all duration-300 lg:col-span-2">
              <h2 className="text-sm font-bold uppercase tracking-widest mb-6 text-neutral-200 flex justify-between items-center">
                <span>Top Revenue Risk Tickets</span>
                <span className="text-[10px] bg-neutral-900 border border-white/10 px-2 py-0.5 rounded-full text-neutral-200 font-mono">
                  Page {revenuePage} of {Math.ceil(revenueMetrics.tableData.length / 6)}
                </span>
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/10 text-[10px] uppercase text-neutral-300 tracking-wider font-bold">
                      <th className="pb-3 pr-4">ID</th>
                      <th className="pb-3 pr-4">Feedback</th>
                      <th className="pb-3 pr-4 text-center">Score</th>
                      <th className="pb-3 pr-4 text-center">Level</th>
                      <th className="pb-3">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedRevenueData.map((row) => (
                      <tr key={row.id} className="border-b border-white/5 last:border-0 hover:bg-neutral-900/40 text-xs">
                        <td className="py-3 pr-4 font-mono font-bold">{row.id}</td>
                        <td className="py-3 pr-4 text-white max-w-xs truncate">{row.text_original}</td>
                        <td className="py-3 pr-4 text-center font-bold">{row.revenue_risk_score || 10}</td>
                        <td className="py-3 pr-4 text-center">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase border ${
                            (row.revenue_risk || 'Low') === 'Critical'
                              ? 'bg-white text-black border-white'
                              : 'bg-neutral-900 text-neutral-200 border-white/10'
                          }`}>
                            {row.revenue_risk || 'Low'}
                          </span>
                        </td>
                        <td className="py-3 font-bold text-white underline cursor-pointer hover:text-white uppercase tracking-wider text-[10px]" onClick={() => triggerToast(`Reviewing ID ${row.id}:\n${row.text_original}`, 'info')}>
                          Inspect
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex gap-2 justify-end mt-4">
                <button
                  disabled={revenuePage === 1}
                  onClick={() => setRevenuePage(p => p - 1)}
                  className="px-3 py-1 bg-black border border-white/10 rounded text-[10px] uppercase font-bold disabled:opacity-30 disabled:cursor-not-allowed hover:border-white/30"
                >
                  Prev
                </button>
                <button
                  disabled={revenuePage >= Math.ceil(revenueMetrics.tableData.length / 6)}
                  onClick={() => setRevenuePage(p => p + 1)}
                  className="px-3 py-1 bg-black border border-white/10 rounded text-[10px] uppercase font-bold disabled:opacity-30 disabled:cursor-not-allowed hover:border-white/30"
                >
                  Next
                </button>
              </div>
            </div>
          </section>
        </>
      )}

      {/* TAB 3: CUSTOMER CHURN PREDICTOR */}
      {activeTab === 'churn' && (
        <>
          {/* TOP KPI SECTION */}
          <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
            <div className="bg-neutral-950 border border-white/10 rounded-xl p-6 hover:border-white/30 transition-all duration-300">
              <div className="flex justify-between items-center mb-3">
                <span className="text-xs text-neutral-200 font-bold uppercase tracking-wider">Likely To Leave</span>
                <Users size={16} className="text-neutral-300" />
              </div>
              <div className="text-4xl font-extrabold tracking-tight">{churnMetrics.leaveCount}</div>
              <p className="text-[10px] text-neutral-300 mt-2 uppercase tracking-wide">High churn risk candidates</p>
            </div>

            <div className="bg-neutral-950 border border-white/10 rounded-xl p-6 hover:border-white/30 transition-all duration-300">
              <div className="flex justify-between items-center mb-3">
                <span className="text-xs text-neutral-200 font-bold uppercase tracking-wider">At Risk Candidates</span>
                <AlertCircle size={16} className="text-neutral-300" />
              </div>
              <div className="text-4xl font-extrabold tracking-tight">{churnMetrics.riskCount}</div>
              <p className="text-[10px] text-neutral-300 mt-2 uppercase tracking-wide">Repeat complaints or bad support</p>
            </div>

            <div className="bg-neutral-950 border border-white/10 rounded-xl p-6 hover:border-white/30 transition-all duration-300">
              <div className="flex justify-between items-center mb-3">
                <span className="text-xs text-neutral-200 font-bold uppercase tracking-wider">Safe Customers</span>
                <Award size={16} className="text-neutral-300" />
              </div>
              <div className="text-4xl font-extrabold tracking-tight">{localFeedbackData.filter(d => (d.churn_risk || 'Safe') === 'Safe').length}</div>
              <p className="text-[10px] text-neutral-300 mt-2 uppercase tracking-wide">Positive/neutral review cases</p>
            </div>

            <div className="bg-neutral-950 border border-white/10 rounded-xl p-6 hover:border-white/30 transition-all duration-300">
              <div className="flex justify-between items-center mb-3">
                <span className="text-xs text-neutral-200 font-bold uppercase tracking-wider">Average Churn Score</span>
                <Activity size={16} className="text-neutral-300" />
              </div>
              <div className="text-4xl font-extrabold tracking-tight">{churnMetrics.avgScore}</div>
              <p className="text-[10px] text-neutral-300 mt-2 uppercase tracking-wide">Overall churn likelihood index</p>
            </div>
          </section>

          <section className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
            {/* Chart */}
            <div className="bg-neutral-950 border border-white/10 rounded-xl p-6 hover:border-white/30 transition-all duration-300">
              <h2 className="text-sm font-bold uppercase tracking-widest mb-6 text-neutral-200 flex items-center gap-2">
                <AlertCircle size={14} />
                <span>Churn Risk Distribution</span>
              </h2>
              <div className="h-48 flex justify-center items-center relative mt-8">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={churnMetrics.chartData} cx="50%" cy="50%" innerRadius={55} outerRadius={75} paddingAngle={4} dataKey="value">
                      <Cell fill="#ffffff" />
                      <Cell fill="#a3a3a3" />
                      <Cell fill="rgba(255,255,255,0.2)" />
                    </Pie>
                    <Tooltip contentStyle={{ backgroundColor: '#000000', border: '1px solid rgba(255,255,255,0.2)', borderRadius: '8px' }} itemStyle={{ color: '#ffffff', fontWeight: 'bold' }} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute flex flex-col items-center justify-center">
                  <span className="text-[10px] text-neutral-300 uppercase tracking-widest font-bold">Churn Risk</span>
                  <span className="text-xl font-extrabold">{(((churnMetrics.leaveCount + churnMetrics.riskCount) / localFeedbackData.length) * 100).toFixed(0)}%</span>
                </div>
              </div>
              <div className="flex justify-between text-[10px] uppercase font-bold tracking-wider mt-4 border-t border-white/5 pt-4 text-neutral-200">
                <div className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-white"></span>
                  <span>Likely to Leave</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-neutral-500"></span>
                  <span>At Risk</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-neutral-900 border border-white/10"></span>
                  <span>Safe</span>
                </div>
              </div>
            </div>

            {/* Churn tickets */}
            <div className="bg-neutral-950 border border-white/10 rounded-xl p-6 hover:border-white/30 transition-all duration-300 lg:col-span-2">
              <h2 className="text-sm font-bold uppercase tracking-widest mb-6 text-neutral-200 flex justify-between items-center">
                <span>Top Retention Churn Risks</span>
                <span className="text-[10px] bg-neutral-900 border border-white/10 px-2 py-0.5 rounded-full text-neutral-200 font-mono">
                  Page {churnPage} of {Math.ceil(churnMetrics.tableData.length / 6)}
                </span>
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/10 text-[10px] uppercase text-neutral-300 tracking-wider font-bold">
                      <th className="pb-3 pr-4">ID</th>
                      <th className="pb-3 pr-4">Feedback</th>
                      <th className="pb-3 pr-4 text-center">Score</th>
                      <th className="pb-3 pr-4 text-center">Status</th>
                      <th className="pb-3">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedChurnData.map((row) => (
                      <tr key={row.id} className="border-b border-white/5 last:border-0 hover:bg-neutral-900/40 text-xs">
                        <td className="py-3 pr-4 font-mono font-bold">{row.id}</td>
                        <td className="py-3 pr-4 text-white max-w-xs truncate">{row.text_original}</td>
                        <td className="py-3 pr-4 text-center font-bold">{row.churn_score || 15}</td>
                        <td className="py-3 pr-4 text-center">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase border ${
                            (row.churn_risk || 'Safe') === 'Likely To Leave'
                              ? 'bg-white text-black border-white'
                              : 'bg-neutral-900 text-neutral-200 border-white/10'
                          }`}>
                            {row.churn_risk || 'Safe'}
                          </span>
                        </td>
                        <td className="py-3 font-bold text-white underline cursor-pointer hover:text-white uppercase tracking-wider text-[10px]" onClick={() => triggerToast(`Retention Case ID ${row.id}:\n${row.text_original}`, 'info')}>
                          Flag Candidate
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex gap-2 justify-end mt-4">
                <button
                  disabled={churnPage === 1}
                  onClick={() => setChurnPage(p => p - 1)}
                  className="px-3 py-1 bg-black border border-white/10 rounded text-[10px] uppercase font-bold disabled:opacity-30 disabled:cursor-not-allowed hover:border-white/30"
                >
                  Prev
                </button>
                <button
                  disabled={churnPage >= Math.ceil(churnMetrics.tableData.length / 6)}
                  onClick={() => setChurnPage(p => p + 1)}
                  className="px-3 py-1 bg-black border border-white/10 rounded text-[10px] uppercase font-bold disabled:opacity-30 disabled:cursor-not-allowed hover:border-white/30"
                >
                  Next
                </button>
              </div>
            </div>
          </section>
        </>
      )}

      {/* TAB 4: COMPLAINT CLUSTERING */}
      {activeTab === 'clusters' && (
        <>
          {/* TOP KPI SECTION */}
          <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
            <div className="bg-neutral-950 border border-white/10 rounded-xl p-6 hover:border-white/30 transition-all duration-300">
              <div className="flex justify-between items-center mb-3">
                <span className="text-xs text-neutral-200 font-bold uppercase tracking-wider">Semantic Clusters</span>
                <Grid size={16} className="text-neutral-300" />
              </div>
              <div className="text-4xl font-extrabold tracking-tight">{clusterMetrics.activeCount}</div>
              <p className="text-[10px] text-neutral-300 mt-2 uppercase tracking-wide">Discovered issue patterns</p>
            </div>

            <div className="bg-neutral-950 border border-white/10 rounded-xl p-6 hover:border-white/30 transition-all duration-300">
              <div className="flex justify-between items-center mb-3">
                <span className="text-xs text-neutral-200 font-bold uppercase tracking-wider">Top Cluster Category</span>
                <Award size={16} className="text-neutral-300" />
              </div>
              <div className="text-2xl font-extrabold tracking-tight truncate uppercase">{clusterMetrics.topCluster}</div>
              <p className="text-[10px] text-neutral-300 mt-2.5 uppercase tracking-wide">Most frequent complaint area</p>
            </div>

            <div className="bg-neutral-950 border border-white/10 rounded-xl p-6 hover:border-white/30 transition-all duration-300">
              <div className="flex justify-between items-center mb-3">
                <span className="text-xs text-neutral-200 font-bold uppercase tracking-wider">Total Cluster Matches</span>
                <MessageSquare size={16} className="text-neutral-300" />
              </div>
              <div className="text-4xl font-extrabold tracking-tight">{localFeedbackData.filter(d => (d.complaint_cluster || 'General Feedback') !== 'General Feedback').length}</div>
              <p className="text-[10px] text-neutral-300 mt-2 uppercase tracking-wide">Tickets matched to a specific complaint pattern</p>
            </div>

            <div className="bg-neutral-950 border border-white/10 rounded-xl p-6 hover:border-white/30 transition-all duration-300">
              <div className="flex justify-between items-center mb-3">
                <span className="text-xs text-neutral-200 font-bold uppercase tracking-wider">Model Model Similarity Threshold</span>
                <Activity size={16} className="text-neutral-300" />
              </div>
              <div className="text-4xl font-extrabold tracking-tight">0.25</div>
              <p className="text-[10px] text-neutral-300 mt-2 uppercase tracking-wide">Minimum similarity for clustering</p>
            </div>
          </section>

          <section className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
            {/* Bar chart of clusters */}
            <div className="bg-neutral-950 border border-white/10 rounded-xl p-6 hover:border-white/30 transition-all duration-300 lg:col-span-1">
              <h2 className="text-sm font-bold uppercase tracking-widest mb-6 text-neutral-200 flex items-center gap-2">
                <BarChart2 size={14} />
                <span>Cluster Frequency</span>
              </h2>
              <div className="h-96">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={clusterMetrics.chartData} layout="vertical" margin={{ top: 10, right: 10, left: -25, bottom: 0 }}>
                    <XAxis type="number" stroke="#ffffff" fontSize={8} tickLine={false} axisLine={{ stroke: 'rgba(255,255,255,0.2)' }} />
                    <YAxis dataKey="name" type="category" stroke="#ffffff" fontSize={8} tickLine={false} axisLine={{ stroke: 'rgba(255,255,255,0.2)' }} width={80} />
                    <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
                    <Bar dataKey="value" fill="rgba(255,255,255,0.2)" radius={[0, 4, 4, 0]}>
                      {clusterMetrics.chartData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.name === clusterMetrics.topCluster ? '#ffffff' : 'rgba(255,255,255,0.2)'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Cluster browser selector */}
            <div className="bg-neutral-950 border border-white/10 rounded-xl p-6 hover:border-white/30 transition-all duration-300 lg:col-span-2">
              <h2 className="text-sm font-bold uppercase tracking-widest mb-6 text-neutral-200 flex justify-between items-center border-b border-white/10 pb-3">
                <span>Cluster Browser Inspector</span>
                <select
                  value={selectedClusterTab}
                  onChange={(e) => setSelectedClusterTab(e.target.value)}
                  className="bg-black border border-white/10 rounded-md px-3 py-1.5 text-xs text-white focus:outline-none focus:border-white/30 cursor-pointer hover:border-white/30 transition-all font-medium"
                >
                  <option value="Payment Issues">Payment Issues</option>
                  <option value="Refund Issues">Refund Issues</option>
                  <option value="Delivery Delays">Delivery Delays</option>
                  <option value="Food Quality">Food Quality</option>
                  <option value="Login Problems">Login Problems</option>
                  <option value="Support Delays">Support Delays</option>
                  <option value="Coupon Issues">Coupon Issues</option>
                  <option value="General Feedback">General Feedback</option>
                </select>
              </h2>
              <div className="space-y-4">
                {selectedClusterFeedbacks.length === 0 ? (
                  <p className="text-xs text-neutral-300 italic py-6 text-center">No tickets categorized in this complaint cluster yet.</p>
                ) : (
                  selectedClusterFeedbacks.map((row) => (
                    <div key={row.id} className="bg-black border border-white/10 p-4 rounded-lg hover:border-white/20 transition-all">
                      <div className="flex justify-between items-center text-[10px] uppercase font-bold text-neutral-300 mb-1">
                        <span>ID: {row.id} | Rating: {row.rating || 'N/A'}</span>
                        <span className="bg-neutral-900 border border-white/10 px-2 py-0.5 rounded text-neutral-200">
                          Match Similarity: {row.cluster_confidence || 50}%
                        </span>
                      </div>
                      <p className="text-xs text-white mb-2 leading-relaxed">"{row.text_original}"</p>
                      <div className="flex gap-4 text-[10px] text-neutral-300 border-t border-white/5 pt-2">
                        <div>
                          <strong>Sentiment:</strong> <span className="text-white">{row.sentiment_corrected}</span>
                        </div>
                        <div>
                          <strong>Severity:</strong> <span className="text-white">{row.severity}</span>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </section>
        </>
      )}

      {/* Custom Keyframe Styles */}
      <style>{`
        @keyframes slideIn {
          from {
            transform: translateX(120%);
            opacity: 0;
          }
          to {
            transform: translateX(0);
            opacity: 1;
          }
        }
        .animate-slide-in {
          animation: slideIn 0.3s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }
      `}</style>

      {/* Toast Notification Popup */}
      {toast && (
        <div className="fixed top-6 right-6 z-50 flex flex-col gap-2 pointer-events-none animate-slide-in">
          <div className="bg-neutral-950 border border-white/10 text-white rounded-lg p-4 shadow-xl flex items-start gap-3 max-w-sm pointer-events-auto transition-all duration-300">
            <div className="mt-0.5">
              {toast.type === 'success' && <Activity size={16} className="text-green-500 animate-pulse" />}
              {toast.type === 'info' && <MessageSquare size={16} className="text-white" />}
              {toast.type === 'warning' && <AlertCircle size={16} className="text-yellow-500" />}
            </div>
            <div>
              <p className="text-[10px] font-mono font-semibold uppercase text-neutral-200">
                {toast.type === 'success' ? 'Notification' : toast.type === 'warning' ? 'Warning' : 'Case Review'}
              </p>
              <p className="text-xs text-neutral-200 mt-1 leading-relaxed whitespace-pre-wrap">{toast.message}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
