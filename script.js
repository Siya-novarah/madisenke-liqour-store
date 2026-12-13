// =================== HAMBURGER MENU ===================
const navLinks = document.querySelector(".nav-links");
const hamburger = document.querySelector(".hamburger");
const backdrop = document.querySelector(".menu-backdrop");

function toggleMenu() {
  hamburger.classList.toggle("active");
  navLinks.classList.toggle("active");
  backdrop.classList.toggle("active");
}

if (hamburger && backdrop && navLinks) {
  hamburger.addEventListener("click", toggleMenu);
  backdrop.addEventListener("click", toggleMenu);

  // Close menu when a nav link is clicked
  navLinks.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      if (navLinks.classList.contains("active")) {
        toggleMenu();
      }
    });
  });
}

// =================== SLIDER ===================
const track = document.querySelector(".slider-track");
const dots = document.querySelectorAll(".slider-dots .dot");
let currentSlide = 0;
let slideInterval;

function goToSlide(index) {
  if (!track || dots.length === 0) return;
  currentSlide = index;
  track.style.transform = `translateX(-${currentSlide * 100}%)`;
  dots.forEach((dot) => dot.classList.remove("active"));
  if (dots[currentSlide]) dots[currentSlide].classList.add("active");
}

function nextSlide() {
  if (dots.length === 0) return;
  currentSlide = (currentSlide + 1) % dots.length;
  goToSlide(currentSlide);
}

if (dots.length > 0) {
  dots.forEach((dot, index) => {
    dot.addEventListener("click", () => {
      goToSlide(index);
      resetInterval();
    });
  });
}

function startInterval() {
  if (track) {
    slideInterval = setInterval(nextSlide, 5000);
  }
}

function resetInterval() {
  clearInterval(slideInterval);
  startInterval();
}

const sliderContainer = document.querySelector(".slider-container");
if (sliderContainer && track) {
  sliderContainer.addEventListener("mouseenter", () =>
    clearInterval(slideInterval),
  );
  sliderContainer.addEventListener("mouseleave", startInterval);
}

startInterval();

// Note: Global cart badge logic has been moved to cart-global.js

// =================== TOAST HELPER (optional, for other pages) ===================
function showToast(message) {
  const toast = document.getElementById("toast");
  const toastMessage = document.getElementById("toast-message");
  if (!toast || !toastMessage) return;
  toastMessage.textContent = message;
  toast.classList.add("show");
  setTimeout(() => {
    toast.classList.remove("show");
  }, 3000);
}
window.showToast = showToast;

// =================== SEARCH BAR & AUTOCOMPLETE ===================
const searchInput = document.getElementById("searchInput");
const searchButton = document.getElementById("searchButton");
const searchBarContainer = document.querySelector(".search-bar");

if (searchInput && searchButton && searchBarContainer) {
  // Create dropdown container
  const dropdown = document.createElement("div");
  dropdown.className = "search-dropdown";
  searchBarContainer.appendChild(dropdown);

  let allProductsCache = null;

  async function fetchAllProductsForSearch() {
    if (allProductsCache) return allProductsCache;
    try {
      if (typeof _supabase !== 'undefined') {
        const { data, error } = await _supabase.from('products').select('*');
        if (!error && data) {
          allProductsCache = data;
          return data;
        }
      }
      const res = await fetch("products.json");
      const json = await res.json();
      allProductsCache = json.products;
      return allProductsCache;
    } catch(e) {
      return [];
    }
  }

  function handleSearch() {
    const query = searchInput.value.trim();
    if (query) {
      window.location.href = `search.html?q=${encodeURIComponent(query)}`;
    }
  }

  searchButton.addEventListener("click", handleSearch);
  
  searchInput.addEventListener("keypress", (e) => {
    if (e.key === "Enter") {
      dropdown.classList.remove("active");
      handleSearch();
    }
  });

  searchInput.addEventListener("input", async (e) => {
    const query = e.target.value.trim().toLowerCase();
    if (!query) {
      dropdown.classList.remove("active");
      return;
    }

    const products = await fetchAllProductsForSearch();
    const matched = products.filter(p => {
      const name = (p.name || "").toLowerCase();
      const cat = (p.category || "").toLowerCase();
      return name.includes(query) || cat.includes(query);
    }).slice(0, 6); // limit to 6 results

    dropdown.innerHTML = "";
    
    if (matched.length === 0) {
      dropdown.innerHTML = '<div class="search-dropdown-empty">No products found</div>';
    } else {
      matched.forEach(p => {
        const item = document.createElement("a");
        item.className = "search-dropdown-item";
        item.href = `product.html?id=${p.id}`;
        
        const price = p.price ? parseFloat(p.price).toFixed(2) : "0.00";
        
        item.innerHTML = `
          <img src="${p.image}" class="search-dropdown-img" alt="${p.name}" />
          <div class="search-dropdown-details">
            <h4>${p.name}</h4>
            <span>R${price} &bull; ${p.category || "General"}</span>
          </div>
        `;
        dropdown.appendChild(item);
      });
    }
    dropdown.classList.add("active");
  });

  // Close dropdown on click outside
  document.addEventListener("click", (e) => {
    if (!searchBarContainer.contains(e.target)) {
      dropdown.classList.remove("active");
    }
  });
}
