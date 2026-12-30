import { Language, ScreenId, UserRole } from '../types/poultry';

export const ROLE_LABELS: Record<UserRole, { en: string; mr: string }> = {
  tenant_owner: { en: 'Owner', mr: 'फार्म मालक' },
  farm_manager: { en: 'Farm Manager', mr: 'फार्म व्यवस्थापक' },
  store_operator: { en: 'Store / Feed Operator', mr: 'भांडार / खाद्य ऑपरेटर' },
  sales_operator: { en: 'Sales / Accounts', mr: 'विक्री / बिलिंग ऑपरेटर' },
  accounts_operator: { en: 'Accounts Operator', mr: 'लेखा ऑपरेटर' },
  employee: { en: 'Farm Employee', mr: 'फार्म कर्मचारी' },
  super_admin: { en: 'Platform Super Admin', mr: 'सुपर ॲडमिन' },
};

export const ROLE_PERMISSIONS: Record<UserRole, ScreenId[]> = {
  tenant_owner: [
    'dashboard',
    'farm_profile',
    'users_roles',
    'batches',
    'health',
    'inventory',
    'eggs',
    'sales',
    'manure_sales',
    'contacts',
    'finance',
    'reports',
    'notifications_audit',
  ],
  farm_manager: [
    'dashboard',
    'batches',
    'health',
    'inventory',
    'eggs',
    'reports',
    'notifications_audit',
  ],
  store_operator: ['dashboard', 'inventory', 'contacts', 'notifications_audit'],
  sales_operator: ['dashboard', 'eggs', 'sales', 'manure_sales', 'contacts', 'notifications_audit'],
  accounts_operator: ['dashboard', 'sales', 'manure_sales', 'contacts', 'finance', 'reports', 'notifications_audit'],
  employee: ['dashboard', 'batches', 'eggs', 'inventory', 'health'],
  super_admin: ['super_admin', 'notifications_audit'],
};

interface Dictionary {
  appTagline: string;
  navGroups: {
    workspace: string;
    operations: string;
    production: string;
    commercial: string;
    finance: string;
    administration: string;
  };
  nav: Record<ScreenId, string>;
  common: {
    save: string;
    cancel: string;
    close: string;
    confirm: string;
    add: string;
    search: string;
    filter: string;
    all: string;
    active: string;
    closed: string;
    date: string;
    status: string;
    actions: string;
    reason: string;
    notes: string;
    actor: string;
    quantity: string;
    rate: string;
    total: string;
    unit: string;
    batch: string;
    farm: string;
    noData: string;
    exportCsv: string;
    print: string;
    resetDemo: string;
    onboardingWizard: string;
    roleView: string;
    restrictedTitle: string;
    restrictedMsg: string;
  };
  dashboard: {
    title: string;
    subtitle: string;
    liveBirds: string;
    activeBatches: string;
    availableEggs: string;
    todayCollected: string;
    monthSales: string;
    operatingResult: string;
    inventoryValue: string;
    eggReconciliation: string;
    opening: string;
    collected: string;
    sold: string;
    adjusted: string;
    closingBalance: string;
    inventorySummary: string;
    feedStock: string;
    hydroponicFodder: string;
    vegetables: string;
    medicine: string;
    alertsAndReminders: string;
    recentActivity: string;
    quickActions: string;
    recordEggs: string;
    recordMortality: string;
    issueFeed: string;
    newSale: string;
  };
  batches: {
    title: string;
    newBatch: string;
    batchCode: string;
    breed: string;
    placementDate: string;
    openingCount: string;
    currentCount: string;
    mortalityTotal: string;
    soldTotal: string;
    recordMortality: string;
    transferBirds: string;
    reconcileStock: string;
    viewLedger: string;
    closeBatch: string;
    reopenBatch: string;
    sexCategory: string;
    countedQty: string;
    targetBatch: string;
  };
  inventory: {
    title: string;
    feed: string;
    hydroponic: string;
    vegetables: string;
    medicine: string;
    addItem: string;
    recordPurchase: string;
    issueStock: string;
    adjustStock: string;
    startHydroponic: string;
    recordYield: string;
    issueFodder: string;
    grainType: string;
    rawInputKg: string;
    expectedYieldKg: string;
    actualYieldKg: string;
    startDate: string;
    readyDate: string;
    expiredFlag: string;
    lowStockFlag: string;
  };
  eggs: {
    title: string;
    recordCollection: string;
    recordAdjustment: string;
    grade: string;
    grades: {
      standard: string;
      large: string;
      pullet: string;
      hatching: string;
    };
    adjustmentReason: string;
  };
  sales: {
    title: string;
    newEggSale: string;
    newBirdSale: string;
    invoiceNumber: string;
    customer: string;
    paymentMode: string;
    paymentStatus: string;
    printBill: string;
    cancelInvoice: string;
    retryPayment: string;
    verifyPayment: string;
    discount: string;
  };
  health: {
    title: string;
    disclaimer: string;
    logEvent: string;
    scheduleReminder: string;
    complete: string;
    reschedule: string;
    overdue: string;
    dueToday: string;
    upcoming: string;
  };
  finance: {
    title: string;
    recordExpense: string;
    recordIncome: string;
    reverseEntry: string;
    totalIncome: string;
    totalExpenses: string;
    netResult: string;
  };
  reports: {
    title: string;
    periodDaily: string;
    periodMonthly: string;
    periodYearly: string;
    fromDate: string;
    toDate: string;
    financialSummary: string;
    eggSummary: string;
    flockSummary: string;
    inventorySummary: string;
  };
}

export const TRANSLATIONS: Record<Language, Dictionary> = {
  en: {
    appTagline: 'Country Chicken Farm Operations',
    navGroups: {
      workspace: 'Workspace',
      operations: 'Operations',
      production: 'Production',
      commercial: 'Commercial',
      finance: 'Finance',
      administration: 'Administration',
    },
    nav: {
      dashboard: 'Dashboard',
      farm_profile: 'Farm Profile',
      users_roles: 'Users & Roles',
      batches: 'Batches & Flock',
      health: 'Health & Vaccines',
      inventory: 'Feed & Inventory',
      eggs: 'Egg Production',
      sales: 'Sales & Billing',
      manure_sales: 'Manure Sales',
      contacts: 'Customers & Suppliers',
      finance: 'Income & Expenses',
      reports: 'Reports & Export',
      notifications_audit: 'Alerts & Audit Log',
      super_admin: 'Super Admin',
    },
    common: {
      save: 'Save',
      cancel: 'Cancel',
      close: 'Close',
      confirm: 'Confirm',
      add: 'Add',
      search: 'Search...',
      filter: 'Filter',
      all: 'All',
      active: 'Active',
      closed: 'Closed',
      date: 'Date',
      status: 'Status',
      actions: 'Actions',
      reason: 'Reason',
      notes: 'Notes',
      actor: 'Recorded By',
      quantity: 'Quantity',
      rate: 'Rate (₹)',
      total: 'Total',
      unit: 'Unit',
      batch: 'Batch',
      farm: 'Farm',
      noData: 'No records found for this selection.',
      exportCsv: 'Export CSV / Excel',
      print: 'Print / PDF',
      resetDemo: 'Reset Demo Data',
      onboardingWizard: 'Farm Setup Wizard',
      roleView: 'Role View',
      restrictedTitle: 'Access Restricted',
      restrictedMsg: 'Your current farm role does not have permission to view or modify this module.',
    },
    dashboard: {
      title: 'Farm Operations Overview',
      subtitle: 'Live flock, egg reconciliation, inventory balances, and operating cashflow.',
      liveBirds: 'Current Live Birds',
      activeBatches: 'Active Batches',
      availableEggs: 'Saleable Egg Stock',
      todayCollected: 'Collected Today',
      monthSales: 'Sales (This Period)',
      operatingResult: 'Operating Result',
      inventoryValue: 'Combined Inventory Value',
      eggReconciliation: 'Egg Stock Reconciliation',
      opening: 'Opening',
      collected: 'Collected',
      sold: 'Sold',
      adjusted: 'Breakage / Adj.',
      closingBalance: 'Closing Stock',
      inventorySummary: 'Inventory Ledger Valuation',
      feedStock: 'Feed',
      hydroponicFodder: 'Hydroponic Fodder',
      vegetables: 'Vegetables & Greens',
      medicine: 'Medicine & Vaccines',
      alertsAndReminders: 'Exceptions & Due Reminders',
      recentActivity: 'Recent Ledger Activity',
      quickActions: 'Quick Daily Entry',
      recordEggs: 'Collect Eggs',
      recordMortality: 'Log Mortality',
      issueFeed: 'Issue Feed',
      newSale: 'Create Sale',
    },
    batches: {
      title: 'Flock Batches & Bird Stock Ledger',
      newBatch: 'New Batch',
      batchCode: 'Batch Code',
      breed: 'Breed / Type',
      placementDate: 'Placement Date',
      openingCount: 'Opening Birds',
      currentCount: 'Current Birds',
      mortalityTotal: 'Mortality',
      soldTotal: 'Birds Sold',
      recordMortality: 'Record Mortality',
      transferBirds: 'Transfer Birds',
      reconcileStock: 'Physical Reconciliation',
      viewLedger: 'Stock Ledger',
      closeBatch: 'Close Batch',
      reopenBatch: 'Reopen Batch',
      sexCategory: 'Sex / Age Group',
      countedQty: 'Physical Counted Birds',
      targetBatch: 'Destination Batch',
    },
    inventory: {
      title: 'Feed, Hydroponic Fodder, Vegetables & Medicine',
      feed: 'Feed',
      hydroponic: 'Hydroponic Fodder',
      vegetables: 'Vegetables',
      medicine: 'Medicine',
      addItem: 'New Item',
      recordPurchase: 'Record Purchase',
      issueStock: 'Daily Issue',
      adjustStock: 'Stock Adjustment',
      startHydroponic: 'Start Hydroponic Batch',
      recordYield: 'Record Ready Yield',
      issueFodder: 'Issue Fodder',
      grainType: 'Raw Grain',
      rawInputKg: 'Raw Input (kg)',
      expectedYieldKg: 'Expected Yield (kg)',
      actualYieldKg: 'Actual Yield (kg)',
      startDate: 'Start Date',
      readyDate: 'Ready Date',
      expiredFlag: 'Expired — Issue Blocked',
      lowStockFlag: 'Low Stock',
    },
    eggs: {
      title: 'Egg Collection, Grading & Reconciliation',
      recordCollection: 'Record Egg Collection',
      recordAdjustment: 'Breakage / Adjustment',
      grade: 'Egg Grade / Size',
      grades: {
        standard: 'Standard Gavran',
        large: 'Large (A-Grade)',
        pullet: 'Pullet / Small',
        hatching: 'Hatching Eggs',
      },
      adjustmentReason: 'Adjustment Reason',
    },
    sales: {
      title: 'Egg & Bird Sales, Billing & Receipts',
      newEggSale: 'New Egg Sale',
      newBirdSale: 'New Bird Sale',
      invoiceNumber: 'Invoice #',
      customer: 'Customer',
      paymentMode: 'Payment Mode',
      paymentStatus: 'Payment Status',
      printBill: 'Print Receipt',
      cancelInvoice: 'Cancel Invoice',
      retryPayment: 'Retry Payment',
      verifyPayment: 'Verify & Mark Paid',
      discount: 'Discount (₹)',
    },
    health: {
      title: 'Health Events, Vaccination & Reminders',
      disclaimer:
        'Farm-entered operational records only. This system does not provide automated veterinary diagnosis or medication dosage advice.',
      logEvent: 'Log Health / Vaccine Event',
      scheduleReminder: 'Schedule Reminder',
      complete: 'Mark Completed',
      reschedule: 'Reschedule',
      overdue: 'Overdue',
      dueToday: 'Due Today',
      upcoming: 'Upcoming',
    },
    finance: {
      title: 'Purchases, Expenses & Non-Sales Income',
      recordExpense: 'Record Expense',
      recordIncome: 'Record Other Income',
      reverseEntry: 'Correction / Reversal',
      totalIncome: 'Total Income (Sales + Other)',
      totalExpenses: 'Total Operating Expenses',
      netResult: 'Net Operating Result',
    },
    reports: {
      title: 'Operational & Financial Reports',
      periodDaily: 'Daily',
      periodMonthly: 'Monthly',
      periodYearly: 'Yearly',
      fromDate: 'From Date',
      toDate: 'To Date',
      financialSummary: 'Income & Expense Statement',
      eggSummary: 'Egg Production & Sale Reconciliation',
      flockSummary: 'Flock Movement Summary',
      inventorySummary: 'Category Inventory Valuation',
    },
  },
  mr: {
    appTagline: 'गावरान कुक्कुटपालन फार्म व्यवस्थापन',
    navGroups: {
      workspace: 'कार्यक्षेत्र',
      operations: 'दैनंदिन कामकाज',
      production: 'अंडी उत्पादन',
      commercial: 'विक्री व ग्राहक',
      finance: 'आर्थिक व्यवहार',
      administration: 'प्रशासन',
    },
    nav: {
      dashboard: 'डॅशबोर्ड',
      farm_profile: 'फार्म प्रोफाइल',
      users_roles: 'कर्मचारी व भूमिका',
      batches: 'बॅचेस व पक्षी साठा',
      health: 'आरोग्य व लसीकरण',
      inventory: 'खाद्य, चारा व औषधे',
      eggs: 'अंडी संकलन व साठा',
      sales: 'विक्री व बिलिंग',
      manure_sales: 'खत विक्री',
      contacts: 'ग्राहक व पुरवठादार',
      finance: 'खर्च व उत्पन्न',
      reports: 'अहवाल व निर्यात',
      notifications_audit: 'सूचना व ऑडिट लॉग',
      super_admin: 'सुपर ॲडमिन',
    },
    common: {
      save: 'जतन करा',
      cancel: 'रद्द करा',
      close: 'बंद करा',
      confirm: 'निश्चित करा',
      add: 'जोडा',
      search: 'शोधा...',
      filter: 'फिल्टर',
      all: 'सर्व',
      active: 'सक्रिय',
      closed: 'बंद',
      date: 'दिनांक',
      status: 'स्थिती',
      actions: 'कृती',
      reason: 'कारण',
      notes: 'टीप',
      actor: 'नोंद करणारे',
      quantity: 'प्रमाण',
      rate: 'दर (₹)',
      total: 'एकूण',
      unit: 'एकक',
      batch: 'बॅच',
      farm: 'फार्म',
      noData: 'निवडलेल्या कालावधीत नोंदी आढळल्या नाहीत.',
      exportCsv: 'CSV / Excel डाउनलोड',
      print: 'प्रिंट / PDF',
      resetDemo: 'डेमो डेटा रिसेट करा',
      onboardingWizard: 'फार्म सेटअप मार्गदर्शक',
      roleView: 'भूमिका बदला',
      restrictedTitle: 'प्रवेश मर्यादित',
      restrictedMsg: 'तुमच्या सध्याच्या भूमिकेला या विभागातील माहिती पाहण्याची किंवा बदलण्याची परवानगी नाही.',
    },
    dashboard: {
      title: 'फार्म कामकाज आढावा',
      subtitle: 'सध्याची पक्षी संख्या, अंडी ताळेबंद, साठा आणि आर्थिक स्थिती.',
      liveBirds: 'सध्याचे जिवंत पक्षी',
      activeBatches: 'सक्रिय बॅचेस',
      availableEggs: 'विक्रीयोग्य अंडी साठा',
      todayCollected: 'आजचे संकलन',
      monthSales: 'एकूण विक्री',
      operatingResult: 'निव्वळ परिचालन नफा/तोटा',
      inventoryValue: 'एकूण साठा मूल्य',
      eggReconciliation: 'अंडी साठा ताळेबंद',
      opening: 'प्रारंभिक साठा',
      collected: 'संकलन',
      sold: 'विक्री',
      adjusted: 'फुटलेली / घट',
      closingBalance: 'शिल्लक साठा',
      inventorySummary: 'विभागनिहाय साठा मूल्य',
      feedStock: 'कोंबडी खाद्य',
      hydroponicFodder: 'हायड्रोपोनिक चारा',
      vegetables: 'भाजीपाला व हिरवा चारा',
      medicine: 'औषधे व लसी',
      alertsAndReminders: 'तातडीच्या सूचना व लसीकरण',
      recentActivity: 'अलीकडील नोंदी',
      quickActions: 'जलद दैनंदिन नोंद',
      recordEggs: 'अंडी नोंदवा',
      recordMortality: 'मरतूक नोंदवा',
      issueFeed: 'खाद्य द्या',
      newSale: 'नवीन विक्री',
    },
    batches: {
      title: 'पक्षी बॅचेस व स्टॉक लेजर',
      newBatch: 'नवीन बॅच',
      batchCode: 'बॅच कोड',
      breed: 'जात / प्रकार',
      placementDate: 'बॅच सुरू दिनांक',
      openingCount: 'प्रारंभिक पक्षी',
      currentCount: 'सध्याचे पक्षी',
      mortalityTotal: 'एकूण मरतूक',
      soldTotal: 'विकलेले पक्षी',
      recordMortality: 'मरतूक नोंदवा',
      transferBirds: 'पक्षी हस्तांतरण',
      reconcileStock: 'प्रत्यक्ष मोजणी जुळवणी',
      viewLedger: 'स्टॉक लेजर',
      closeBatch: 'बॅच बंद करा',
      reopenBatch: 'पुन्हा सुरू करा',
      sexCategory: 'लिंग / वयोगट',
      countedQty: 'प्रत्यक्ष मोजलेले पक्षी',
      targetBatch: 'लक्ष्य बॅच',
    },
    inventory: {
      title: 'खाद्य, हायड्रोपोनिक चारा, भाजीपाला व औषधे',
      feed: 'कोंबडी खाद्य',
      hydroponic: 'हायड्रोपोनिक चारा',
      vegetables: 'भाजीपाला',
      medicine: 'औषधे व लसी',
      addItem: 'नवीन वस्तू',
      recordPurchase: 'खरेदी नोंदवा',
      issueStock: 'वापर / वाटप नोंदवा',
      adjustStock: 'साठा दुरुस्ती',
      startHydroponic: 'नवीन हायड्रोपोनिक बॅच',
      recordYield: 'तयार उत्पादन नोंदवा',
      issueFodder: 'चारा वाटप करा',
      grainType: 'कच्चे धान्य',
      rawInputKg: 'कच्चे धान्य (किलो)',
      expectedYieldKg: 'अपेक्षित चारा (किलो)',
      actualYieldKg: 'प्रत्यक्ष चारा (किलो)',
      startDate: 'सुरुवात दिनांक',
      readyDate: 'तयार दिनांक',
      expiredFlag: 'मुदत संपलेली — वापर बंद',
      lowStockFlag: 'कमी साठा',
    },
    eggs: {
      title: 'अंडी संकलन, प्रतवारी व ताळेबंद',
      recordCollection: 'अंडी संकलन नोंदवा',
      recordAdjustment: 'फुटलेली / घट नोंदवा',
      grade: 'अंडी प्रतवारी / आकार',
      grades: {
        standard: 'सामान्य गावरान',
        large: 'मोठी (A-ग्रेड)',
        pullet: 'लहान / पुलेट',
        hatching: 'उबवणीची अंडी',
      },
      adjustmentReason: 'घटीचे कारण',
    },
    sales: {
      title: 'अंडी व पक्षी विक्री, बिले व पावती',
      newEggSale: 'नवीन अंडी विक्री',
      newBirdSale: 'नवीन पक्षी विक्री',
      invoiceNumber: 'बिल क्र.',
      customer: 'ग्राहक',
      paymentMode: 'पेमेंट पद्धत',
      paymentStatus: 'पेमेंट स्थिती',
      printBill: 'बिल प्रिंट करा',
      cancelInvoice: 'बिल रद्द करा',
      retryPayment: 'पुन्हा प्रयत्न करा',
      verifyPayment: 'पडताळणी करून जमा करा',
      discount: 'सवलत (₹)',
    },
    health: {
      title: 'आरोग्य नोंदी, लसीकरण व वेळापत्रक',
      disclaimer:
        'केवळ फार्मवरील कामाच्या नोंदीसाठी. ही प्रणाली स्वयंचलित पशुवैद्यकीय निदान किंवा औषधाचे प्रमाण सुचवत नाही.',
      logEvent: 'आरोग्य / लसीकरण नोंदवा',
      scheduleReminder: 'नवीन आठवण (Reminder)',
      complete: 'पूर्ण झाले',
      reschedule: 'पुढे ढकला',
      overdue: 'मुदत उलटली',
      dueToday: 'आजची मुदत',
      upcoming: 'आगामी',
    },
    finance: {
      title: 'खरेदी, खर्च आणि इतर उत्पन्न',
      recordExpense: 'खर्च नोंदवा',
      recordIncome: 'इतर उत्पन्न नोंदवा',
      reverseEntry: 'दुरुस्ती / रिव्हर्सल नोंद',
      totalIncome: 'एकूण उत्पन्न (विक्री + इतर)',
      totalExpenses: 'एकूण परिचालन खर्च',
      netResult: 'निव्वळ परिचालन निकाल',
    },
    reports: {
      title: 'दैनिक, मासिक व वार्षिक अहवाल',
      periodDaily: 'दैनिक',
      periodMonthly: 'मासिक',
      periodYearly: 'वार्षिक',
      fromDate: 'पासून दिनांक',
      toDate: 'पर्यंत दिनांक',
      financialSummary: 'उत्पन्न व खर्च अहवाल',
      eggSummary: 'अंडी संकलन व विक्री ताळेबंद',
      flockSummary: 'पक्षी साठा हालचाल',
      inventorySummary: 'साठा वर्गवारी मूल्य',
    },
  },
};
