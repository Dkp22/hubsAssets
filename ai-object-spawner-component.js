// AI Object Spawner Component for Hubs
// This component creates an in-world AI assistant that spawns objects based on user requests

AFRAME.registerComponent("ai-object-spawner", {
  schema: {
    apiUrl: { 
      type: "string", 
      default: "http://localhost:3000/api/spawn-object" 
    },
    triggerDistance: { 
      type: "number", 
      default: 3 
    },
    aiName: { 
      type: "string", 
      default: "AI Assistant" 
    }
  },

  init() {
    // Make this entity interactable
    this.el.setAttribute("class", "interactable");
    this.el.setAttribute("single-action-button", "");
    this.el.setAttribute("hoverable-visuals", "");
    
    // Event listeners
    this.el.addEventListener("interact", this.onClick.bind(this));
    this.el.addEventListener("hovered", this.onHover.bind(this));
    this.el.addEventListener("unhovered", this.onUnhover.bind(this));
    
    // Proximity detection
    this.setupProximityDetection();
    this.createVisualIndicator();
    this.userNearby = false;
    
    console.log("✅ AI Object Spawner component initialized");
  },

  createVisualIndicator() {
    const indicator = document.createElement("a-ring");
    indicator.setAttribute("radius-inner", "0.4");
    indicator.setAttribute("radius-outer", "0.5");
    indicator.setAttribute("color", "#00ff00");
    indicator.setAttribute("position", "0 0.1 0");
    indicator.setAttribute("rotation", "-90 0 0");
    indicator.setAttribute("opacity", "0.3");
    indicator.setAttribute("visible", false);
    indicator.id = "ai-spawner-indicator";
    this.el.appendChild(indicator);
  },

  setupProximityDetection() {
    this.proximityCheck = setInterval(() => {
      const player = document.querySelector("#avatar-pov-node");
      if (!player) return;

      const distance = this.el.object3D.position.distanceTo(player.object3D.position);
      const wasNearby = this.userNearby;
      this.userNearby = distance < this.data.triggerDistance;
      
      if (this.userNearby && !wasNearby) {
        this.onUserApproached();
      } else if (!this.userNearby && wasNearby) {
        this.onUserLeft();
      }
    }, 1000);
  },

  onUserApproached() {
    this.showIndicator(true);
    this.showGreeting();
  },

  onUserLeft() {
    this.showIndicator(false);
    this.hideGreeting();
  },

  showGreeting() {
    if (this.greetingText) return;
    
    this.greetingText = document.createElement("a-text");
    this.greetingText.setAttribute("value", `👋 Click me to add objects to the room!`);
    this.greetingText.setAttribute("position", "0 2 0");
    this.greetingText.setAttribute("align", "center");
    this.greetingText.setAttribute("width", "4");
    this.greetingText.setAttribute("color", "#ffffff");
    this.greetingText.setAttribute("background-color", "#000000");
    this.greetingText.setAttribute("padding", "0.2");
    this.el.appendChild(this.greetingText);
  },

  hideGreeting() {
    if (this.greetingText) {
      this.el.removeChild(this.greetingText);
      this.greetingText = null;
    }
  },

  showIndicator(show) {
    const indicator = document.getElementById("ai-spawner-indicator");
    if (indicator) {
      indicator.setAttribute("visible", show);
    }
  },

  onHover() {
    this.el.setAttribute("material", "emissive", "#00ff00");
    this.el.setAttribute("material", "emissiveIntensity", "0.5");
  },

  onUnhover() {
    this.el.setAttribute("material", "emissive", "#000000");
    this.el.setAttribute("material", "emissiveIntensity", "0");
  },

  onClick() {
    this.promptForInput();
  },

  promptForInput() {
    // Use browser prompt (simple, works everywhere)
    const userRequest = prompt(
      `What would you like to add to the room?\n\n` +
      `Examples:\n` +
      `- "a picture of a flower"\n` +
      `- "a sunset image"\n` +
      `- "a picture of a cat"`
    );
    
    if (userRequest && userRequest.trim().length > 0) {
      this.processRequest(userRequest.trim());
    }
  },

  async processRequest(userRequest) {
    this.showThinkingIndicator();

    try {
      // Call AI service
      const response = await fetch(this.data.apiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          request: userRequest,
          roomId: window.APP?.hub?.hub_id,
          userId: window.APP?.hubChannel?.sessionId
        })
      });

      if (!response.ok) {
        throw new Error(`AI service error: ${response.statusText}`);
      }

      const data = await response.json();

      if (data.success && data.assetUrl) {
        // Spawn the object
        this.spawnObject(data.assetUrl, data.description);
        this.showSuccessMessage(`Added ${data.description}!`);
      } else {
        throw new Error(data.error || "Failed to find asset");
      }
    } catch (error) {
      console.error("Error processing request:", error);
      this.showErrorMessage(`Sorry, I couldn't add that. ${error.message}`);
    } finally {
      this.hideThinkingIndicator();
    }
  },

  spawnObject(assetUrl, description) {
    // Check if we have the necessary Hubs functions
    if (!window.APP || !window.APP.world) {
      console.error("APP.world not available");
      this.showErrorMessage("Hubs system not ready. Please try again.");
      return;
    }

    if (!window.APP.hubChannel || !window.APP.hubChannel.can("spawn_and_move_media")) {
      this.showErrorMessage("You don't have permission to spawn objects in this room.");
      return;
    }

    // Try to use Hubs' spawnFromUrl if available (new loader system)
    if (typeof spawnFromUrl === "function") {
      try {
        spawnFromUrl(assetUrl);
        console.log(`✅ Spawned: ${description}`);
        return;
      } catch (e) {
        console.warn("spawnFromUrl failed, trying alternative method");
      }
    }

    // Alternative: Use the chat command as fallback
    if (window.APP?.hubChannel) {
      // Send as chat command - this will spawn the object
      window.APP.hubChannel.sendMessage(`/add ${assetUrl}`, "chat");
      console.log(`✅ Spawned via chat command: ${description}`);
      return;
    }

    this.showErrorMessage("Failed to spawn object. Please try the chat command: /add " + assetUrl);
  },

  showThinkingIndicator() {
    if (this.thinkingIndicator) return;
    
    this.thinkingIndicator = document.createElement("a-text");
    this.thinkingIndicator.setAttribute("value", "🤔 Finding that for you...");
    this.thinkingIndicator.setAttribute("position", "0 2.5 0");
    this.thinkingIndicator.setAttribute("align", "center");
    this.thinkingIndicator.setAttribute("color", "#ffff00");
    this.el.appendChild(this.thinkingIndicator);
  },

  hideThinkingIndicator() {
    if (this.thinkingIndicator) {
      this.el.removeChild(this.thinkingIndicator);
      this.thinkingIndicator = null;
    }
  },

  showSuccessMessage(message) {
    const successText = document.createElement("a-text");
    successText.setAttribute("value", `✅ ${message}`);
    successText.setAttribute("position", "0 2.5 0");
    successText.setAttribute("align", "center");
    successText.setAttribute("color", "#00ff00");
    successText.setAttribute("width", "4");
    this.el.appendChild(successText);
    
    setTimeout(() => {
      if (successText.parentNode) {
        this.el.removeChild(successText);
      }
    }, 3000);
  },

  showErrorMessage(message) {
    const errorText = document.createElement("a-text");
    errorText.setAttribute("value", `❌ ${message}`);
    errorText.setAttribute("position", "0 2.5 0");
    errorText.setAttribute("align", "center");
    errorText.setAttribute("color", "#ff0000");
    errorText.setAttribute("width", "4");
    this.el.appendChild(errorText);
    
    setTimeout(() => {
      if (errorText.parentNode) {
        this.el.removeChild(errorText);
      }
    }, 5000);
  },

  remove() {
    if (this.proximityCheck) {
      clearInterval(this.proximityCheck);
    }
    this.hideGreeting();
    this.hideThinkingIndicator();
  }
});

