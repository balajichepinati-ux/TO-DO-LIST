/* ============================================
   TASKFLOW — JavaScript Application Logic
   Modular Architecture with Pure Vanilla ES6+
   ============================================ */

// ============================================
// STATE MANAGER — Single Source of Truth
// ============================================

const StateManager = (() => {
    let state = {
        tasks: [],
        filter: 'all',
        search: '',
        theme: localStorage.getItem('theme') || 'dark',
        sortBy: 'newest',
        selectedPriority: 'medium',
        selectedCategories: [],
        onboardingComplete: localStorage.getItem('onboardingComplete') === 'true',
        editingTaskId: null,
    };

    const subscribers = [];

    const subscribe = (callback) => {
        subscribers.push(callback);
        return () => {
            subscribers.splice(subscribers.indexOf(callback), 1);
        };
    };

    const notify = () => {
        subscribers.forEach(cb => cb(state));
    };

    const updateState = (updates) => {
        state = { ...state, ...updates };
        notify();
    };

    const getState = () => ({ ...state });

    const loadFromStorage = () => {
        const stored = localStorage.getItem('taskflow_state');
        if (stored) {
            const parsed = JSON.parse(stored);
            state = { ...state, ...parsed };
        }
    };

    const saveToStorage = () => {
        localStorage.setItem('taskflow_state', JSON.stringify({
            tasks: state.tasks,
            filter: state.filter,
            theme: state.theme,
            selectedPriority: state.selectedPriority,
            selectedCategories: state.selectedCategories,
            onboardingComplete: state.onboardingComplete,
        }));
    };

    return { updateState, getState, subscribe, notify, loadFromStorage, saveToStorage };
})();

// ============================================
// TASK SERVICE — CRUD Operations
// ============================================

const TaskService = (() => {
    const addTask = (text, priority = 'medium', category = null) => {
        const state = StateManager.getState();
        const task = {
            id: Date.now(),
            text,
            priority,
            category,
            completed: false,
            createdAt: new Date().toISOString(),
            dueDate: null,
        };
        state.tasks.unshift(task);
        StateManager.updateState({ tasks: state.tasks });
        StateManager.saveToStorage();
        ToastSystem.show(`✅ Task added: "${text}"`, 'success');
        return task;
    };

    const updateTask = (id, updates) => {
        const state = StateManager.getState();
        const task = state.tasks.find(t => t.id === id);
        if (task) {
            Object.assign(task, updates);
            StateManager.updateState({ tasks: state.tasks });
            StateManager.saveToStorage();
        }
    };

    const deleteTask = (id) => {
        const state = StateManager.getState();
        const task = state.tasks.find(t => t.id === id);
        state.tasks = state.tasks.filter(t => t.id !== id);
        StateManager.updateState({ tasks: state.tasks });
        StateManager.saveToStorage();
        ToastSystem.show(`🗑️ Task deleted: "${task?.text || 'Unknown'}"`, 'info');
    };

    const toggleComplete = (id) => {
        const state = StateManager.getState();
        const task = state.tasks.find(t => t.id === id);
        if (task) {
            task.completed = !task.completed;
            StateManager.updateState({ tasks: state.tasks });
            StateManager.saveToStorage();
            
            if (task.completed) {
                const allCompleted = state.tasks.every(t => t.completed);
                if (allCompleted) {
                    ToastSystem.show('🎉 All tasks completed! Amazing work!', 'success');
                }
            }
        }
    };

    const clearCompleted = () => {
        const state = StateManager.getState();
        const count = state.tasks.filter(t => t.completed).length;
        state.tasks = state.tasks.filter(t => !t.completed);
        StateManager.updateState({ tasks: state.tasks });
        StateManager.saveToStorage();
        ToastSystem.show(`🗑️ Cleared ${count} completed task${count !== 1 ? 's' : ''}`, 'info');
    };

    return { addTask, updateTask, deleteTask, toggleComplete, clearCompleted };
})();

// ============================================
// FILTER ENGINE — Multi-dimensional Filtering
// ============================================

const FilterEngine = (() => {
    const applyFilters = (tasks, state) => {
        let filtered = [...tasks];

        // Status filter
        if (state.filter === 'active') {
            filtered = filtered.filter(t => !t.completed);
        } else if (state.filter === 'completed') {
            filtered = filtered.filter(t => t.completed);
        } else if (state.filter === 'high') {
            filtered = filtered.filter(t => t.priority === 'high');
        }

        // Search filter
        if (state.search.trim()) {
            const query = state.search.toLowerCase();
            filtered = filtered.filter(t => 
                t.text.toLowerCase().includes(query)
            );
        }

        // Category filter
        if (state.selectedCategories.length > 0) {
            filtered = filtered.filter(t => 
                state.selectedCategories.includes(t.category)
            );
        }

        return filtered;
    };

    const sortTasks = (tasks, sortBy) => {
        const sorted = [...tasks];
        
        switch (sortBy) {
            case 'newest':
                return sorted.sort((a, b) => 
                    new Date(b.createdAt) - new Date(a.createdAt)
                );
            case 'oldest':
                return sorted.sort((a, b) => 
                    new Date(a.createdAt) - new Date(b.createdAt)
                );
            case 'priority':
                const priorityOrder = { high: 0, medium: 1, low: 2 };
                return sorted.sort((a, b) => 
                    priorityOrder[a.priority] - priorityOrder[b.priority]
                );
            case 'alpha':
                return sorted.sort((a, b) => 
                    a.text.localeCompare(b.text)
                );
            default:
                return sorted;
        }
    };

    return { applyFilters, sortTasks };
})();

// ============================================
// STATS ENGINE — Live Statistics
// ============================================

const StatsEngine = (() => {
    const calculateStats = (tasks) => {
        const total = tasks.length;
        const completed = tasks.filter(t => t.completed).length;
        const active = total - completed;
        const productivity = total === 0 ? 0 : Math.round((completed / total) * 100);

        return { total, completed, active, productivity };
    };

    const updateStats = (tasks) => {
        const stats = calculateStats(tasks);

        // Update stat cards
        document.querySelector('[data-stat="total"] .stat-value').textContent = stats.total;
        document.querySelector('[data-stat="completed"] .stat-value').textContent = stats.completed;
        document.querySelector('[data-stat="active"] .stat-value').textContent = stats.active;
        document.querySelector('[data-stat="productivity"] .stat-value').textContent = stats.productivity + '%';

        // Update progress ring
        const ring = document.querySelector('.progress-ring-fill');
        const circumference = 2 * Math.PI * 45;
        const offset = stats.total === 0 ? circumference : 
            circumference * (1 - stats.completed / stats.total);
        ring.style.strokeDashoffset = offset;

        // Update arc gauge
        const arc = document.querySelector('.arc-fill');
        const arcCircumference = 157;
        const arcOffset = (100 - stats.productivity) * (arcCircumference / 100);
        arc.style.strokeDashoffset = arcOffset;
    };

    return { calculateStats, updateStats };
})();

// ============================================
// ANIMATION ENGINE — Physics & Animations
// ============================================

const AnimationEngine = (() => {
    const addCardEntryAnimation = (element) => {
        element.style.animation = 'none';
        element.offsetHeight; // Trigger reflow
        element.style.animation = '';
    };

    const celebrateCompletion = (element) => {
        const checkbox = element.querySelector('.task-checkbox');
        checkbox.classList.add('checked');
        element.classList.add('completed');

        // Confetti burst
        createConfetti(element);
    };

    const createConfetti = (element) => {
        const rect = element.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;

        for (let i = 0; i < 8; i++) {
            const confetti = document.createElement('div');
            confetti.style.position = 'fixed';
            confetti.style.pointerEvents = 'none';
            confetti.style.left = centerX + 'px';
            confetti.style.top = centerY + 'px';
            confetti.style.width = '8px';
            confetti.style.height = '8px';
            confetti.style.borderRadius = '50%';
            confetti.style.background = ['#7c3aed', '#06b6d4', '#8b5cf6', '#10b981'][Math.floor(Math.random() * 4)];
            confetti.style.animation = `confetti ${0.6 + Math.random() * 0.4}s ease-out forwards`;
            confetti.style.transform = `translate(${(Math.random() - 0.5) * 100}px, ${(Math.random() - 0.5) * 100}px)`;
            document.body.appendChild(confetti);

            setTimeout(() => confetti.remove(), 1000);
        }
    };

    const animateTaskDelete = (element) => {
        element.style.animation = 'none';
        element.offsetHeight;
        element.style.animation = 'fadeInUp 0.3s ease-out reverse';
        
        setTimeout(() => element.remove(), 300);
    };

    const tiltCard = (element, e) => {
        const rect = element.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;
        
        const mouseX = e.clientX - centerX;
        const mouseY = e.clientY - centerY;
        
        const rotateX = (mouseY / (rect.height / 2)) * 5;
        const rotateY = (mouseX / (rect.width / 2)) * 5;
        
        element.style.transform = `perspective(1000px) rotateX(${rotateX}deg) rotateY(${rotateY}deg)`;
    };

    const resetCard = (element) => {
        element.style.transform = '';
    };

    return { 
        addCardEntryAnimation, 
        celebrateCompletion, 
        animateTaskDelete,
        tiltCard,
        resetCard 
    };
})();

// ============================================
// RENDERER — DOM Generation & Updates
// ============================================

const Renderer = (() => {
    const renderTaskCard = (task) => {
        const card = document.createElement('div');
        card.className = 'task-card';
        card.id = `task-${task.id}`;
        card.dataset.taskId = task.id;
        
        // Calculate stagger animation
        const index = Array.from(document.querySelectorAll('.task-card')).length;
        card.style.setProperty('--index-delay', `${index * 50}ms`);
        card.style.setProperty('--delay', `${(index % 5) * 0.3}s`);

        const categoryEmojis = {
            work: '💼',
            personal: '👤',
            health: '💪',
            learning: '📚'
        };

        const priorityEmojis = {
            low: '🟢',
            medium: '🟡',
            high: '🔴'
        };

        const timeAgo = getTimeAgo(new Date(task.createdAt));

        card.innerHTML = `
            <div class="task-header">
                <div class="task-checkbox ${task.completed ? 'checked' : ''}" data-task-id="${task.id}"></div>
                <div class="task-content">
                    <div class="task-text editable" data-task-id="${task.id}">${escapeHtml(task.text)}</div>
                    <div class="task-meta">
                        <span class="task-priority ${task.priority}">${priorityEmojis[task.priority]} ${task.priority}</span>
                        ${task.category ? `<span class="task-category">${categoryEmojis[task.category]} ${task.category}</span>` : ''}
                        <span class="task-time">${timeAgo}</span>
                    </div>
                </div>
            </div>
            <div class="task-actions">
                <button class="task-action-btn delete-btn" data-task-id="${task.id}" title="Delete">🗑️</button>
            </div>
        `;

        return card;
    };

    const renderTasks = (tasks) => {
        const taskList = document.getElementById('taskList');
        const emptyState = document.getElementById('emptyState');
        
        if (tasks.length === 0) {
            taskList.innerHTML = '';
            emptyState.style.display = 'block';
            return;
        }

        emptyState.style.display = 'none';
        taskList.innerHTML = '';

        tasks.forEach((task, index) => {
            const card = renderTaskCard(task);
            taskList.appendChild(card);
            AnimationEngine.addCardEntryAnimation(card);
            attachCardEventListeners(card, task.id);
        });

        StatsEngine.updateStats(tasks);
    };

    const attachCardEventListeners = (card, taskId) => {
        const checkbox = card.querySelector('.task-checkbox');
        const deleteBtn = card.querySelector('.delete-btn');
        const taskText = card.querySelector('.task-text');

        checkbox.addEventListener('click', () => {
            TaskService.toggleComplete(taskId);
            const state = StateManager.getState();
            const task = state.tasks.find(t => t.id === taskId);
            if (task.completed) {
                AnimationEngine.celebrateCompletion(card);
            } else {
                checkbox.classList.remove('checked');
                card.classList.remove('completed');
            }
        });

        deleteBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            AnimationEngine.animateTaskDelete(card);
            setTimeout(() => TaskService.deleteTask(taskId), 300);
        });

        taskText.addEventListener('dblclick', () => {
            const input = document.createElement('input');
            input.type = 'text';
            input.value = task.text;
            input.className = 'task-edit-input';
            input.style.cssText = `
                width: 100%;
                padding: 8px 12px;
                background: rgba(255,255,255,0.1);
                border: 1px solid rgba(124,58,237,0.5);
                border-radius: 8px;
                color: #f8fafc;
                font-family: inherit;
                font-size: inherit;
                outline: none;
            `;
            
            taskText.parentElement.replaceChild(input, taskText);
            input.focus();
            input.select();

            const save = () => {
                if (input.value.trim()) {
                    TaskService.updateTask(taskId, { text: input.value.trim() });
                    ToastSystem.show('✏️ Task updated', 'info');
                }
                const newTaskText = document.createElement('div');
                newTaskText.className = 'task-text editable';
                newTaskText.dataset.taskId = taskId;
                newTaskText.textContent = input.value || taskText.textContent;
                input.parentElement.replaceChild(newTaskText, input);
                attachCardEventListeners(card, taskId);
            };

            input.addEventListener('blur', save);
            input.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') save();
                if (e.key === 'Escape') input.parentElement.replaceChild(taskText.cloneNode(true), input);
            });
        });

        card.addEventListener('mouseenter', (e) => AnimationEngine.tiltCard(card, e));
        card.addEventListener('mousemove', (e) => AnimationEngine.tiltCard(card, e));
        card.addEventListener('mouseleave', () => AnimationEngine.resetCard(card));
    };

    return { renderTasks, renderTaskCard };
})();

// ============================================
// TOAST SYSTEM — Notifications
// ============================================

const ToastSystem = (() => {
    const show = (message, type = 'info', duration = 3000) => {
        const container = document.getElementById('toastContainer');
        const toast = document.createElement('div');
        toast.className = 'toast';
        toast.innerHTML = `
            <span class="toast-icon">${getIconForType(type)}</span>
            <div class="toast-content">
                <div class="toast-message">${message}</div>
            </div>
            <div class="toast-progress"></div>
        `;

        container.appendChild(toast);

        setTimeout(() => {
            toast.classList.add('exit');
            setTimeout(() => toast.remove(), 300);
        }, duration);
    };

    const getIconForType = (type) => {
        const icons = {
            success: '✅',
            error: '❌',
            info: 'ℹ️',
            warning: '⚠️'
        };
        return icons[type] || icons.info;
    };

    return { show };
})();

// ============================================
// THEME ENGINE — Dark/Light Mode
// ============================================

const ThemeEngine = (() => {
    const toggleTheme = () => {
        const state = StateManager.getState();
        const newTheme = state.theme === 'dark' ? 'light' : 'dark';
        
        StateManager.updateState({ theme: newTheme });
        StateManager.saveToStorage();
        applyTheme(newTheme);
    };

    const applyTheme = (theme) => {
        const body = document.body;
        const themeToggle = document.getElementById('themeToggle');
        
        if (theme === 'light') {
            body.classList.add('light-mode');
            themeToggle.textContent = '☀️';
        } else {
            body.classList.remove('light-mode');
            themeToggle.textContent = '🌙';
        }
    };

    return { toggleTheme, applyTheme };
})();

// ============================================
// KEYBOARD SHORTCUTS MANAGER
// ============================================

const KeyboardManager = (() => {
    const register = () => {
        document.addEventListener('keydown', (e) => {
            // N — New task
            if (e.key === 'n' && !isInputFocused()) {
                e.preventDefault();
                document.getElementById('taskInput').focus();
            }

            // / — Search
            if (e.key === '/' && !isInputFocused()) {
                e.preventDefault();
                document.getElementById('searchInput').focus();
            }

            // T — Toggle theme
            if (e.key === 't' && !isInputFocused()) {
                e.preventDefault();
                ThemeEngine.toggleTheme();
            }

            // ? — Show shortcuts
            if (e.key === '?' && !isInputFocused()) {
                e.preventDefault();
                const panel = document.getElementById('shortcutsPanel');
                panel.classList.toggle('hidden');
            }

            // Esc — Clear/close
            if (e.key === 'Escape') {
                document.getElementById('searchInput').value = '';
                document.getElementById('shortcutsPanel').classList.add('hidden');
                StateManager.updateState({ search: '' });
                updateTasksDisplay();
            }
        });
    };

    const isInputFocused = () => {
        return ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName);
    };

    return { register };
})();

// ============================================
// ONBOARDING SYSTEM
// ============================================

const OnboardingSystem = (() => {
    const steps = [
        {
            title: '👋 Welcome to TaskFlow',
            text: 'A cinematic task manager with stunning 3D animations. Let\'s take a tour!',
            target: '.hero-title',
            position: 'bottom'
        },
        {
            title: '✍️ Add Your First Task',
            text: 'Type your task here and press Enter. You can set priority and category too!',
            target: '.task-input',
            position: 'bottom'
        },
        {
            title: '📊 Track Progress',
            text: 'Your stats update automatically. Watch your productivity percentage grow!',
            target: '[data-stat="productivity"]',
            position: 'bottom'
        },
        {
            title: '🎨 Customize Your Experience',
            text: 'Toggle between dark and light mode. Keyboard shortcuts are available with "?"',
            target: '.theme-toggle',
            position: 'bottom'
        }
    ];

    let currentStep = 0;

    const start = () => {
        if (StateManager.getState().onboardingComplete) return;
        
        const overlay = document.getElementById('onboardingOverlay');
        overlay.classList.remove('hidden');
        showStep(0);
    };

    const showStep = (stepIndex) => {
        currentStep = stepIndex;
        const step = steps[stepIndex];
        const target = document.querySelector(step.target);

        if (!target) {
            skip();
            return;
        }

        const rect = target.getBoundingClientRect();
        const spotlight = document.querySelector('.onboarding-spotlight');
        const tooltip = document.querySelector('.onboarding-tooltip');

        spotlight.style.left = (rect.left + rect.width / 2) + 'px';
        spotlight.style.top = (rect.top + rect.height / 2) + 'px';
        spotlight.style.width = (rect.width + 40) + 'px';
        spotlight.style.height = (rect.height + 40) + 'px';

        document.getElementById('tooltipTitle').textContent = step.title;
        document.getElementById('tooltipText').textContent = step.text;

        // Position tooltip
        tooltip.style.left = (rect.left + rect.width / 2 - 150) + 'px';
        tooltip.style.top = (rect.bottom + 20) + 'px';

        // Update progress dots
        const dotsContainer = document.getElementById('progressDots');
        dotsContainer.innerHTML = '';
        steps.forEach((_, i) => {
            const dot = document.createElement('div');
            dot.className = `progress-dot ${i === stepIndex ? 'active' : ''}`;
            dot.addEventListener('click', () => showStep(i));
            dotsContainer.appendChild(dot);
        });

        document.getElementById('nextStep').textContent = stepIndex === steps.length - 1 ? 'Done' : 'Next';
    };

    const nextStep = () => {
        if (currentStep < steps.length - 1) {
            showStep(currentStep + 1);
        } else {
            complete();
        }
    };

    const complete = () => {
        const overlay = document.getElementById('onboardingOverlay');
        overlay.classList.add('hidden');
        StateManager.updateState({ onboardingComplete: true });
        StateManager.saveToStorage();
        ToastSystem.show('🎉 Tour complete! Happy task managing!', 'success');
    };

    const skip = () => {
        complete();
    };

    return { start, nextStep, skip };
})();

// ============================================
// EVENT HANDLERS
// ============================================

const setupEventHandlers = () => {
    // Task input
    const taskInput = document.getElementById('taskInput');
    const addTaskBtn = document.getElementById('addTaskBtn');

    const addNewTask = () => {
        const text = taskInput.value.trim();
        if (!text) {
            ToastSystem.show('⚠️ Please enter a task', 'warning');
            return;
        }

        const state = StateManager.getState();
        TaskService.addTask(text, state.selectedPriority, state.selectedCategories[0] || null);
        taskInput.value = '';
        updateTasksDisplay();
    };

    taskInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') addNewTask();
    });

    addTaskBtn.addEventListener('click', addNewTask);

    // Priority selector
    document.querySelectorAll('.priority-pill').forEach(pill => {
        pill.addEventListener('click', () => {
            document.querySelectorAll('.priority-pill').forEach(p => p.classList.remove('active'));
            pill.classList.add('active');
            StateManager.updateState({ selectedPriority: pill.dataset.priority });
        });
    });

    // Category selector
    document.querySelectorAll('.category-pill').forEach(pill => {
        pill.addEventListener('click', () => {
            pill.classList.toggle('active');
            const state = StateManager.getState();
            const category = pill.dataset.category;
            if (state.selectedCategories.includes(category)) {
                state.selectedCategories = state.selectedCategories.filter(c => c !== category);
            } else {
                state.selectedCategories.push(category);
            }
            StateManager.updateState({ selectedCategories: state.selectedCategories });
        });
    });

    // Search
    const searchInput = document.getElementById('searchInput');
    const clearSearch = document.getElementById('clearSearch');

    searchInput.addEventListener('input', (e) => {
        StateManager.updateState({ search: e.target.value });
        clearSearch.classList.toggle('visible', e.target.value.length > 0);
        updateTasksDisplay();
    });

    clearSearch.addEventListener('click', () => {
        searchInput.value = '';
        StateManager.updateState({ search: '' });
        clearSearch.classList.remove('visible');
        updateTasksDisplay();
    });

    // Filter pills
    document.querySelectorAll('.filter-pill').forEach(pill => {
        pill.addEventListener('click', () => {
            document.querySelectorAll('.filter-pill').forEach(p => p.classList.remove('active'));
            pill.classList.add('active');
            StateManager.updateState({ filter: pill.dataset.filter });
            updateTasksDisplay();
        });
    });

    // Sort select
    document.getElementById('sortSelect').addEventListener('change', (e) => {
        StateManager.updateState({ sortBy: e.target.value });
        updateTasksDisplay();
    });

    // Theme toggle
    document.getElementById('themeToggle').addEventListener('click', ThemeEngine.toggleTheme);

    // Template chips
    document.querySelectorAll('.template-chip').forEach(chip => {
        chip.addEventListener('click', () => {
            document.getElementById('taskInput').value = chip.dataset.template;
            document.getElementById('taskInput').focus();
        });
    });

    // Keyboard shortcuts
    document.getElementById('closeShortcuts').addEventListener('click', () => {
        document.getElementById('shortcutsPanel').classList.add('hidden');
    });

    // Onboarding
    document.getElementById('nextStep').addEventListener('click', () => OnboardingSystem.nextStep());
    document.getElementById('skipTutorial').addEventListener('click', () => OnboardingSystem.skip());

    // Close modals on escape or backdrop click
    document.getElementById('shortcutsPanel').addEventListener('click', (e) => {
        if (e.target.id === 'shortcutsPanel') {
            e.target.classList.add('hidden');
        }
    });

    document.getElementById('onboardingOverlay').addEventListener('click', (e) => {
        if (e.target.id === 'onboardingOverlay') {
            OnboardingSystem.skip();
        }
    });
};

// ============================================
// UPDATE DISPLAY
// ============================================

const updateTasksDisplay = () => {
    const state = StateManager.getState();
    let filtered = FilterEngine.applyFilters(state.tasks, state);
    const sorted = FilterEngine.sortTasks(filtered, state.sortBy);
    Renderer.renderTasks(sorted);
};

// ============================================
// UTILITY FUNCTIONS
// ============================================

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function getTimeAgo(date) {
    const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
    
    if (seconds < 60) return 'just now';
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
    if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`;
    
    return date.toLocaleDateString();
}

// ============================================
// INITIALIZATION
// ============================================

document.addEventListener('DOMContentLoaded', () => {
    // Load state from storage
    StateManager.loadFromStorage();
    const state = StateManager.getState();

    // Apply theme
    ThemeEngine.applyTheme(state.theme);

    // Subscribe to state changes
    StateManager.subscribe(() => {
        updateTasksDisplay();
    });

    // Setup event handlers
    setupEventHandlers();

    // Register keyboard shortcuts
    KeyboardManager.register();

    // Initial render
    updateTasksDisplay();

    // Start onboarding if needed
    if (!state.onboardingComplete) {
        setTimeout(() => OnboardingSystem.start(), 500);
    }

    // Add ripple effect to buttons
    document.querySelectorAll('button').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const ripple = btn.querySelector('.button-ripple');
            if (ripple) {
                const rect = btn.getBoundingClientRect();
                ripple.style.left = (e.clientX - rect.left) + 'px';
                ripple.style.top = (e.clientY - rect.top) + 'px';
                ripple.style.animation = 'none';
                ripple.offsetHeight;
                ripple.style.animation = 'ripple 0.6s ease-out';
            }
        });
    });

    // Add ripple animation
    const style = document.createElement('style');
    style.textContent = `
        @keyframes ripple {
            from {
                width: 0;
                height: 0;
                opacity: 0.8;
            }
            to {
                width: 400px;
                height: 400px;
                opacity: 0;
            }
        }
    `;
    document.head.appendChild(style);

    console.log('✨ TaskFlow by Balaji — initialized successfully!');
});

// ============================================
// Handle task card interaction through state
// ============================================

StateManager.subscribe(() => {
    const state = StateManager.getState();
    // Auto-update when state changes
    if (document.getElementById('taskList').children.length > 0) {
        updateTasksDisplay();
    }
});
